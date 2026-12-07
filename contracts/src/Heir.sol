// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title Heir
 * @notice Wills on Elysium: HYPE and tokens that go to the heirs you name if you stop checking in.
 *
 *         A will holds HYPE and up to `MAX_TOKENS` tokens, names 1 to `MAX_HEIRS` heirs with a share each (in basis
 *         points, adding up to 100%), and has a check-in period (7 days to 2 years). Its owner checks in by calling
 *         `checkIn`, and every other change they make (a deposit, a withdrawal, new heirs, a new period) counts as a
 *         check-in too. Until the will is opened, its owner can take anything out, change anything, or close it.
 *
 *         Once a full period has passed since the last check-in, the will is due: any heir can open it by claiming.
 *         The first claim freezes what the will holds, and from then on each heir can claim their share of every asset,
 *         once each. An owner who is merely late can still check in while the will is due, as long as no heir has
 *         claimed yet.
 *
 *         The fee (`feeBps` when the will was made, 1% at launch, at most 3%) is taken only from the HYPE paid to heirs,
 *         and goes to the fee vault. Making a will, deposits, check-ins, withdrawals and tokens are never charged. The
 *         contract owner can change only the fee for wills made afterwards.
 */
contract Heir is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 300;
    uint256 public constant MIN_PERIOD = 7 days;
    uint256 public constant MAX_PERIOD = 730 days;
    uint256 public constant MAX_HEIRS = 10;
    uint256 public constant MAX_TOKENS = 20;
    uint256 public constant MAX_LABEL = 40;
    /// @notice The asset id used for HYPE in balances, claims and events.
    address public constant HYPE = address(0);

    struct Will {
        address owner;
        uint40 createdAt;
        uint40 lastSeen; // the last check-in
        uint40 openedAt; // zero until an heir opens it
        uint32 period; // seconds without a check-in after which the will is due
        uint16 feeBps; // the fee on HYPE paid to heirs, fixed when the will is made
        bool closed; // its owner closed it and took everything back
        string label;
    }

    /// @notice A will with its heirs and what it holds now (`assets[0]` is HYPE).
    struct WillView {
        uint256 id;
        Will will;
        address[] heirs;
        uint16[] shares;
        address[] assets;
        uint256[] amounts;
    }

    address payable public immutable feeVault;
    uint16 public feeBps;

    Will[] private _wills;
    mapping(uint256 id => address[]) private _heirs;
    mapping(uint256 id => uint16[]) private _shares;
    mapping(uint256 id => address[]) private _tokens; // tokens it holds, HYPE not included
    mapping(uint256 id => mapping(address asset => uint256)) private _left; // held now (what's left to claim once open)
    mapping(uint256 id => mapping(address asset => uint256)) private _atOpen; // held when it was opened
    mapping(uint256 id => address[]) private _openTokens; // the tokens it held when it was opened
    mapping(uint256 id => mapping(address asset => uint256)) private _claims; // heirs who claimed the asset
    mapping(uint256 id => mapping(address heir => mapping(address asset => bool))) public claimed;
    mapping(address wallet => uint256[]) private _byOwner;
    mapping(address wallet => uint256[]) private _byHeir; // every will that ever named the wallet (check `heirsOf`)

    event Created(uint256 indexed id, address indexed owner, uint32 period, uint16 feeBps, string label);
    event HeirsSet(uint256 indexed id, address[] heirs, uint16[] shares);
    event PeriodSet(uint256 indexed id, uint32 period);
    event LabelSet(uint256 indexed id, string label);
    event CheckedIn(uint256 indexed id, uint40 at);
    event Deposited(uint256 indexed id, address indexed asset, uint256 amount);
    event Withdrawn(uint256 indexed id, address indexed asset, uint256 amount);
    event Closed(uint256 indexed id);
    event Opened(uint256 indexed id, address indexed by);
    event Claimed(uint256 indexed id, address indexed heir, address indexed asset, uint256 amount, uint256 fee);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadWill();
    error BadHeirs();
    error BadPeriod();
    error BadLabel();
    error BadAmount();
    error BadAsset();
    error TooManyTokens();
    error NotOwner();
    error NotHeir();
    error NotDue();
    error Locked();
    error AlreadyClaimed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // ------------------------------------------------------------------ owners

    /// @notice Makes a will holding the HYPE sent with it. `shares` are in basis points and add up to 10000.
    function create(address[] calldata heirs, uint16[] calldata shares, uint32 period, string calldata label)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        _checkPeriod(period);
        _checkLabel(label);
        id = _wills.length;
        _wills.push(
            Will({
                owner: msg.sender,
                createdAt: uint40(block.timestamp),
                lastSeen: uint40(block.timestamp),
                openedAt: 0,
                period: period,
                feeBps: feeBps,
                closed: false,
                label: label
            })
        );
        _byOwner[msg.sender].push(id);
        emit Created(id, msg.sender, period, feeBps, label);
        emit CheckedIn(id, uint40(block.timestamp));
        _setHeirs(id, heirs, shares);
        if (msg.value != 0) {
            _left[id][HYPE] = msg.value;
            emit Deposited(id, HYPE, msg.value);
        }
    }

    /// @notice Checks in on each of `ids`: resets the countdown to a full period from now.
    function checkIn(uint256[] calldata ids) external {
        for (uint256 i; i < ids.length; ++i) _mine(ids[i]);
    }

    /// @notice Adds the HYPE sent to will `id`.
    function deposit(uint256 id) external payable nonReentrant {
        _mine(id);
        if (msg.value == 0) revert BadAmount();
        _left[id][HYPE] += msg.value;
        emit Deposited(id, HYPE, msg.value);
    }

    /// @notice Adds `amount` of `token` to will `id` (approve it first). Counts what actually arrived.
    function depositToken(uint256 id, address token, uint256 amount) external nonReentrant {
        _mine(id);
        if (token == HYPE || token.code.length == 0) revert BadAsset();
        if (amount == 0) revert BadAmount();
        uint256 before = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        uint256 got = IERC20(token).balanceOf(address(this)) - before;
        if (got == 0) revert BadAmount();
        if (_left[id][token] == 0) {
            if (_tokens[id].length >= MAX_TOKENS) revert TooManyTokens();
            _tokens[id].push(token);
        }
        _left[id][token] += got;
        emit Deposited(id, token, got);
    }

    /// @notice Takes `amount` of `asset` (HYPE is address(0)) out of will `id`, back to its owner.
    function withdraw(uint256 id, address asset, uint256 amount) external nonReentrant {
        _mine(id);
        _take(id, asset, amount);
        _pay(asset, msg.sender, amount);
    }

    /// @notice Closes will `id` and sends everything it holds back to its owner.
    function close(uint256 id) external nonReentrant {
        _mine(id);
        _wills[id].closed = true;
        emit Closed(id);
        address[] memory tokens = _tokens[id];
        uint256 hype = _left[id][HYPE];
        if (hype != 0) _take(id, HYPE, hype);
        for (uint256 i; i < tokens.length; ++i) {
            uint256 a = _left[id][tokens[i]];
            _take(id, tokens[i], a);
            IERC20(tokens[i]).safeTransfer(msg.sender, a);
        }
        if (hype != 0) _sendHype(msg.sender, hype);
    }

    /// @notice Names new heirs and shares for will `id`.
    function setHeirs(uint256 id, address[] calldata heirs, uint16[] calldata shares) external {
        _mine(id);
        _setHeirs(id, heirs, shares);
    }

    /// @notice Changes the check-in period of will `id`.
    function setPeriod(uint256 id, uint32 period) external {
        _mine(id);
        _checkPeriod(period);
        _wills[id].period = period;
        emit PeriodSet(id, period);
    }

    /// @notice Renames will `id` (a short name shown on its page; public on-chain like everything else).
    function setLabel(uint256 id, string calldata label) external {
        _mine(id);
        _checkLabel(label);
        _wills[id].label = label;
        emit LabelSet(id, label);
    }

    // ------------------------------------------------------------------- heirs

    /// @notice Claims the sender's share of each of `assets` (HYPE is address(0)) from will `id`. The will must be due
    ///         (a full period without a check-in) or already open; the first claim opens it and freezes what it holds.
    function claim(uint256 id, address[] calldata assets) external nonReentrant {
        Will storage w = _get(id);
        uint256 share = _shareOf(id, msg.sender);
        if (share == 0) revert NotHeir();
        if (w.openedAt == 0) _open(id, w);
        uint256 n = _heirs[id].length;
        for (uint256 i; i < assets.length; ++i) {
            address a = assets[i];
            if (_atOpen[id][a] == 0) revert BadAsset();
            if (claimed[id][msg.sender][a]) revert AlreadyClaimed();
            claimed[id][msg.sender][a] = true;
            // The last heir to claim an asset gets what's left, so no rounding dust stays behind.
            uint256 amount = ++_claims[id][a] == n ? _left[id][a] : Math.mulDiv(_atOpen[id][a], share, BPS);
            _left[id][a] -= amount;
            uint256 fee = a == HYPE ? (amount * w.feeBps) / BPS : 0;
            emit Claimed(id, msg.sender, a, amount - fee, fee);
            if (a == HYPE) {
                if (fee != 0) _sendHype(feeVault, fee);
                _sendHype(msg.sender, amount - fee);
            } else {
                IERC20(a).safeTransfer(msg.sender, amount);
            }
        }
    }

    // ------------------------------------------------------------------- views

    function willCount() external view returns (uint256) {
        return _wills.length;
    }

    function getWill(uint256 id) public view returns (WillView memory v) {
        v.id = id;
        v.will = _get(id);
        v.heirs = _heirs[id];
        v.shares = _shares[id];
        address[] storage tokens = _tokens[id];
        v.assets = new address[](tokens.length + 1);
        v.amounts = new uint256[](tokens.length + 1);
        v.amounts[0] = _left[id][HYPE];
        for (uint256 i; i < tokens.length; ++i) {
            v.assets[i + 1] = tokens[i];
            v.amounts[i + 1] = _left[id][tokens[i]];
        }
    }

    function getWills(uint256[] calldata ids) external view returns (WillView[] memory out) {
        out = new WillView[](ids.length);
        for (uint256 i; i < ids.length; ++i) out[i] = getWill(ids[i]);
    }

    /// @notice Whether will `id` can be claimed now: open, or a full period has passed since the last check-in.
    function isDue(uint256 id) public view returns (bool) {
        Will storage w = _get(id);
        if (w.closed) return false;
        return w.openedAt != 0 || block.timestamp >= uint256(w.lastSeen) + w.period;
    }

    /// @notice When will `id` becomes due unless its owner checks in.
    function dueAt(uint256 id) external view returns (uint256) {
        Will storage w = _get(id);
        return uint256(w.lastSeen) + w.period;
    }

    /// @notice What `heir` would get from will `id` per asset (after the fee): from what it holds now if it isn't open
    ///         yet, or from what's left to them if it is. Zero for assets they've already claimed.
    function dueTo(uint256 id, address heir) external view returns (address[] memory assets, uint256[] memory amounts) {
        Will storage w = _get(id);
        uint256 share = _shareOf(id, heir);
        bool open = w.openedAt != 0;
        address[] storage tokens = open ? _openTokens[id] : _tokens[id];
        assets = new address[](tokens.length + 1);
        amounts = new uint256[](tokens.length + 1);
        uint256 n = _heirs[id].length;
        for (uint256 i; i <= tokens.length; ++i) {
            address a = i == 0 ? HYPE : tokens[i - 1];
            assets[i] = a;
            if (share == 0 || w.closed || claimed[id][heir][a]) continue;
            uint256 amount;
            if (!open) amount = Math.mulDiv(_left[id][a], share, BPS);
            else if (_claims[id][a] + 1 == n) amount = _left[id][a];
            else amount = Math.mulDiv(_atOpen[id][a], share, BPS);
            amounts[i] = a == HYPE ? amount - (amount * w.feeBps) / BPS : amount;
        }
    }

    /// @notice Wills made by `wallet`.
    function willsOf(address wallet) external view returns (uint256[] memory) {
        return _byOwner[wallet];
    }

    /// @notice Wills that name `wallet` as an heir now.
    function heirOf(address wallet) external view returns (uint256[] memory out) {
        uint256[] storage all = _byHeir[wallet];
        uint256[] memory hit = new uint256[](all.length);
        uint256 n;
        for (uint256 i; i < all.length; ++i) {
            uint256 id = all[i];
            if (_shareOf(id, wallet) == 0) continue;
            bool seen;
            for (uint256 j; j < n; ++j) if (hit[j] == id) seen = true;
            if (!seen) hit[n++] = id;
        }
        out = new uint256[](n);
        for (uint256 i; i < n; ++i) out[i] = hit[i];
    }

    /// @notice `heir`'s share of will `id`, in basis points (zero if it doesn't name them).
    function shareOf(uint256 id, address heir) external view returns (uint256) {
        _get(id);
        return _shareOf(id, heir);
    }

    // ------------------------------------------------------------------- owner

    /// @notice Changes the fee on HYPE paid to heirs, for wills made from now on.
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // ---------------------------------------------------------------- internal

    /// Checks that the sender owns will `id` and it's still theirs to change, and checks them in.
    function _mine(uint256 id) private {
        Will storage w = _get(id);
        if (msg.sender != w.owner) revert NotOwner();
        if (w.closed || w.openedAt != 0) revert Locked();
        w.lastSeen = uint40(block.timestamp);
        emit CheckedIn(id, uint40(block.timestamp));
    }

    function _open(uint256 id, Will storage w) private {
        if (w.closed) revert Locked();
        if (block.timestamp < uint256(w.lastSeen) + w.period) revert NotDue();
        w.openedAt = uint40(block.timestamp);
        _atOpen[id][HYPE] = _left[id][HYPE];
        address[] storage tokens = _tokens[id];
        for (uint256 i; i < tokens.length; ++i) _atOpen[id][tokens[i]] = _left[id][tokens[i]];
        _openTokens[id] = tokens;
        emit Opened(id, msg.sender);
    }

    function _take(uint256 id, address asset, uint256 amount) private {
        uint256 held = _left[id][asset];
        if (amount == 0 || amount > held) revert BadAmount();
        _left[id][asset] = held - amount;
        if (asset != HYPE && held == amount) {
            address[] storage tokens = _tokens[id];
            for (uint256 i; i < tokens.length; ++i) {
                if (tokens[i] == asset) {
                    tokens[i] = tokens[tokens.length - 1];
                    tokens.pop();
                    break;
                }
            }
        }
        emit Withdrawn(id, asset, amount);
    }

    function _pay(address asset, address to, uint256 amount) private {
        if (asset == HYPE) _sendHype(to, amount);
        else IERC20(asset).safeTransfer(to, amount);
    }

    function _setHeirs(uint256 id, address[] calldata heirs, uint16[] calldata shares) private {
        uint256 n = heirs.length;
        if (n == 0 || n > MAX_HEIRS || shares.length != n) revert BadHeirs();
        uint256 total;
        for (uint256 i; i < n; ++i) {
            address h = heirs[i];
            if (h == address(0) || h == msg.sender || shares[i] == 0) revert BadHeirs();
            for (uint256 j; j < i; ++j) if (heirs[j] == h) revert BadHeirs();
            total += shares[i];
            _byHeir[h].push(id);
        }
        if (total != BPS) revert BadHeirs();
        _heirs[id] = heirs;
        _shares[id] = shares;
        emit HeirsSet(id, heirs, shares);
    }

    function _shareOf(uint256 id, address heir) private view returns (uint256) {
        address[] storage heirs = _heirs[id];
        for (uint256 i; i < heirs.length; ++i) if (heirs[i] == heir) return _shares[id][i];
        return 0;
    }

    function _checkPeriod(uint32 period) private pure {
        if (period < MIN_PERIOD || period > MAX_PERIOD) revert BadPeriod();
    }

    function _checkLabel(string calldata label) private pure {
        if (bytes(label).length > MAX_LABEL) revert BadLabel();
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }

    function _get(uint256 id) private view returns (Will storage) {
        if (id >= _wills.length) revert BadWill();
        return _wills[id];
    }

    function _sendHype(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
