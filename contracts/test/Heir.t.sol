// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {HeirFeeVault} from "../src/HeirFeeVault.sol";
import {Heir} from "../src/Heir.sol";

contract MockCoin is ERC20 {
    constructor(string memory s) ERC20(s, s) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// A coin that keeps 1% of every transfer.
contract TaxCoin is ERC20 {
    constructor() ERC20("Tax", "TAX") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            super._update(from, address(0xdead), value / 100);
            value -= value / 100;
        }
        super._update(from, to, value);
    }
}

/// A coin whose transfers out can be switched off (a paused or broken token).
contract StuckCoin is ERC20 {
    bool public stuck;

    constructor() ERC20("Stuck", "STUCK") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setStuck(bool s) external {
        stuck = s;
    }

    function _update(address from, address to, uint256 value) internal override {
        require(!stuck, "stuck");
        super._update(from, to, value);
    }
}

contract HeirTest is Test {
    HeirFeeVault vault;
    Heir heir;
    MockCoin coin;
    address alice = makeAddr("alice"); // makes the will
    address bob = makeAddr("bob"); // heir
    address carol = makeAddr("carol"); // heir
    address dave = makeAddr("dave");
    address constant HYPE = address(0);
    uint32 constant PERIOD = 30 days;

    function setUp() public {
        vault = new HeirFeeVault(address(this), makeAddr("treasury"));
        heir = new Heir(address(this), payable(address(vault)), 100);
        coin = new MockCoin("COIN");
        coin.mint(alice, 1_000_000 ether);
        vm.deal(alice, 1000 ether);
        vm.prank(alice);
        coin.approve(address(heir), type(uint256).max);
    }

    function _two(uint16 bobShare) internal view returns (address[] memory h, uint16[] memory s) {
        h = new address[](2);
        s = new uint16[](2);
        (h[0], h[1], s[0], s[1]) = (bob, carol, bobShare, 10_000 - bobShare);
    }

    function _will(uint256 hype) internal returns (uint256 id) {
        (address[] memory h, uint16[] memory s) = _two(7000);
        vm.prank(alice);
        id = heir.create{value: hype}(h, s, PERIOD, "Family");
    }

    function _assets(address a) internal pure returns (address[] memory x) {
        x = new address[](1);
        x[0] = a;
    }

    function _both(address token) internal pure returns (address[] memory x) {
        x = new address[](2);
        (x[0], x[1]) = (HYPE, token);
    }

    function test_fullLifecycle() public {
        uint256 id = _will(10 ether);
        vm.prank(alice);
        heir.depositToken(id, address(coin), 300_000 ether);

        Heir.WillView memory v = heir.getWill(id);
        assertEq(v.will.owner, alice);
        assertEq(v.will.label, "Family");
        assertEq(v.assets.length, 2);
        assertEq(v.amounts[0], 10 ether);
        assertEq(v.assets[1], address(coin));
        assertEq(v.amounts[1], 300_000 ether);
        assertEq(heir.heirOf(bob).length, 1);
        assertEq(heir.willsOf(alice).length, 1);

        // Not due yet.
        vm.warp(block.timestamp + PERIOD - 1);
        assertFalse(heir.isDue(id));
        vm.prank(bob);
        vm.expectRevert(Heir.NotDue.selector);
        heir.claim(id, _both(address(coin)));

        // A full period without a check-in: bob opens it and takes 70%, less 1% on the HYPE.
        vm.warp(block.timestamp + 1);
        assertTrue(heir.isDue(id));
        (, uint256[] memory due) = heir.dueTo(id, bob);
        assertEq(due[0], 6.93 ether);
        assertEq(due[1], 210_000 ether);
        vm.prank(bob);
        heir.claim(id, _both(address(coin)));
        assertEq(bob.balance, 6.93 ether);
        assertEq(coin.balanceOf(bob), 210_000 ether);
        assertEq(address(vault).balance, 0.07 ether);

        // The owner can't change anything once it's open.
        vm.startPrank(alice);
        vm.expectRevert(Heir.Locked.selector);
        heir.checkIn(_ids(id));
        vm.expectRevert(Heir.Locked.selector);
        heir.withdraw(id, HYPE, 1 ether);
        vm.stopPrank();

        // Bob can't claim twice; dave isn't an heir.
        vm.prank(bob);
        vm.expectRevert(Heir.AlreadyClaimed.selector);
        heir.claim(id, _assets(HYPE));
        vm.prank(dave);
        vm.expectRevert(Heir.NotHeir.selector);
        heir.claim(id, _assets(HYPE));

        // Carol takes the rest, and the contract is empty.
        vm.prank(carol);
        heir.claim(id, _both(address(coin)));
        assertEq(carol.balance, 2.97 ether);
        assertEq(coin.balanceOf(carol), 90_000 ether);
        assertEq(address(vault).balance, 0.1 ether);
        assertEq(address(heir).balance, 0);
        assertEq(coin.balanceOf(address(heir)), 0);
    }

    function test_checkInsKeepItClosed() public {
        uint256 id = _will(1 ether);
        uint256 t0 = block.timestamp;
        // Each change counts as a check-in.
        vm.warp(t0 + 20 days);
        vm.prank(alice);
        heir.deposit{value: 1 ether}(id);
        vm.warp(t0 + 40 days);
        assertFalse(heir.isDue(id));
        assertEq(heir.dueAt(id), t0 + 20 days + PERIOD);
        vm.warp(t0 + 49 days);
        vm.prank(alice);
        heir.checkIn(_ids(id));
        vm.warp(t0 + 78 days);
        assertFalse(heir.isDue(id));

        // Late, but nobody has claimed: the owner can still check in.
        vm.warp(t0 + 90 days);
        assertTrue(heir.isDue(id));
        vm.prank(alice);
        heir.checkIn(_ids(id));
        assertFalse(heir.isDue(id));
        vm.prank(bob);
        vm.expectRevert(Heir.NotDue.selector);
        heir.claim(id, _assets(HYPE));

        // Only the owner can check in.
        vm.prank(bob);
        vm.expectRevert(Heir.NotOwner.selector);
        heir.checkIn(_ids(id));
    }

    function test_withdrawAndClose() public {
        uint256 id = _will(5 ether);
        MockCoin other = new MockCoin("OTHER");
        other.mint(alice, 100 ether);
        vm.startPrank(alice);
        other.approve(address(heir), type(uint256).max);
        heir.depositToken(id, address(coin), 1000 ether);
        heir.depositToken(id, address(other), 100 ether);

        // Taking a token out in full drops it from the list.
        heir.withdraw(id, address(coin), 1000 ether);
        assertEq(heir.getWill(id).assets.length, 2);
        assertEq(heir.getWill(id).assets[1], address(other));
        vm.expectRevert(Heir.BadAmount.selector);
        heir.withdraw(id, HYPE, 6 ether);
        heir.withdraw(id, HYPE, 2 ether);

        uint256 before = alice.balance;
        heir.close(id);
        vm.stopPrank();
        assertEq(alice.balance - before, 3 ether);
        assertEq(other.balanceOf(alice), 100 ether);
        assertEq(coin.balanceOf(alice), 1_000_000 ether);
        assertEq(address(heir).balance, 0);
        assertTrue(heir.getWill(id).will.closed);

        // A closed will is never due and can't be reopened or claimed.
        vm.warp(block.timestamp + 365 days);
        assertFalse(heir.isDue(id));
        vm.prank(bob);
        vm.expectRevert(Heir.Locked.selector);
        heir.claim(id, _assets(HYPE));
        vm.prank(alice);
        vm.expectRevert(Heir.Locked.selector);
        heir.deposit{value: 1 ether}(id);
    }

    function test_rulesForHeirsPeriodAndLabel() public {
        vm.startPrank(alice);
        (address[] memory h, uint16[] memory s) = _two(6000);
        s[1] = 3000; // adds up to 90%
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(h, s, PERIOD, "");
        (h, s) = _two(6000);
        h[1] = bob; // the same heir twice
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(h, s, PERIOD, "");
        (h, s) = _two(6000);
        h[1] = alice; // yourself
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(h, s, PERIOD, "");
        (h, s) = _two(10_000); // a zero share
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(h, s, PERIOD, "");
        (h, s) = _two(6000);
        h[1] = address(0);
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(h, s, PERIOD, "");
        address[] memory many = new address[](11);
        uint16[] memory parts = new uint16[](11);
        for (uint256 i; i < 11; ++i) (many[i], parts[i]) = (address(uint160(100 + i)), i == 0 ? 0 : 1000);
        vm.expectRevert(Heir.BadHeirs.selector);
        heir.create(many, parts, PERIOD, "");

        (h, s) = _two(6000);
        vm.expectRevert(Heir.BadPeriod.selector);
        heir.create(h, s, 7 days - 1, "");
        vm.expectRevert(Heir.BadPeriod.selector);
        heir.create(h, s, 730 days + 1, "");
        vm.expectRevert(Heir.BadLabel.selector);
        heir.create(h, s, PERIOD, "a label that is much too long to fit in forty bytes");
        uint256 id = heir.create(h, s, 7 days, "");

        // New heirs: the old one drops out of heirOf.
        address[] memory one = new address[](1);
        uint16[] memory all = new uint16[](1);
        (one[0], all[0]) = (dave, 10_000);
        heir.setHeirs(id, one, all);
        heir.setPeriod(id, 365 days);
        heir.setLabel(id, "Kids");
        vm.stopPrank();
        assertEq(heir.heirOf(bob).length, 0);
        assertEq(heir.heirOf(dave)[0], id);
        assertEq(heir.shareOf(id, dave), 10_000);
        assertEq(heir.getWill(id).will.period, 365 days);
        assertEq(heir.getWill(id).will.label, "Kids");

        vm.prank(bob);
        vm.expectRevert(Heir.NotOwner.selector);
        heir.setPeriod(id, 30 days);
        vm.expectRevert(Heir.BadWill.selector);
        heir.getWill(99);
    }

    function test_tokensCountWhatArrivedAndAreCapped() public {
        uint256 id = _will(0);
        TaxCoin tax = new TaxCoin();
        tax.mint(alice, 1000 ether);
        vm.startPrank(alice);
        tax.approve(address(heir), type(uint256).max);
        heir.depositToken(id, address(tax), 1000 ether);
        assertEq(heir.getWill(id).amounts[1], 990 ether);
        vm.expectRevert(Heir.BadAsset.selector);
        heir.depositToken(id, address(0), 1);
        vm.expectRevert(Heir.BadAsset.selector);
        heir.depositToken(id, dave, 1);
        for (uint256 i; i < 19; ++i) {
            MockCoin c = new MockCoin("C");
            c.mint(alice, 1);
            c.approve(address(heir), 1);
            heir.depositToken(id, address(c), 1);
        }
        MockCoin last = new MockCoin("LAST");
        last.mint(alice, 1);
        last.approve(address(heir), 1);
        vm.expectRevert(Heir.TooManyTokens.selector);
        heir.depositToken(id, address(last), 1);
        vm.stopPrank();
    }

    function test_aStuckTokenDoesNotBlockTheRest() public {
        uint256 id = _will(4 ether);
        StuckCoin stuck = new StuckCoin();
        stuck.mint(alice, 100 ether);
        vm.startPrank(alice);
        stuck.approve(address(heir), type(uint256).max);
        heir.depositToken(id, address(stuck), 100 ether);
        vm.stopPrank();
        stuck.setStuck(true);
        vm.warp(block.timestamp + PERIOD);

        vm.prank(bob);
        vm.expectRevert(bytes("stuck"));
        heir.claim(id, _both(address(stuck)));
        vm.prank(bob);
        heir.claim(id, _assets(HYPE));
        assertEq(bob.balance, 2.772 ether);

        // Bob can still take the token later, once it moves again.
        stuck.setStuck(false);
        vm.prank(bob);
        heir.claim(id, _assets(address(stuck)));
        assertEq(stuck.balanceOf(bob), 70 ether);
        vm.prank(bob);
        vm.expectRevert(Heir.BadAsset.selector);
        heir.claim(id, _assets(address(coin)));
    }

    function test_feeIsFixedWhenTheWillIsMade() public {
        uint256 id = _will(10 ether);
        vm.expectRevert(Heir.InvalidConfig.selector);
        heir.setFee(301);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        heir.setFee(0);
        heir.setFee(300);
        uint256 later = _will(10 ether);
        vm.warp(block.timestamp + PERIOD);
        vm.prank(carol);
        heir.claim(id, _assets(HYPE));
        assertEq(carol.balance, 2.97 ether); // 1%
        vm.prank(carol);
        heir.claim(later, _assets(HYPE));
        assertEq(carol.balance, 2.97 ether + 2.91 ether); // 3%
    }

    function test_openingWithNothingToClaimAndHeirsWithoutHype() public {
        uint256 id = _will(0);
        vm.prank(alice);
        heir.depositToken(id, address(coin), 10 ether);
        vm.warp(block.timestamp + PERIOD);
        vm.prank(carol);
        heir.claim(id, new address[](0)); // opens it
        assertGt(heir.getWill(id).will.openedAt, 0);
        vm.prank(carol);
        vm.expectRevert(Heir.BadAsset.selector); // it held no HYPE
        heir.claim(id, _assets(HYPE));
        vm.prank(carol);
        heir.claim(id, _assets(address(coin)));
        assertEq(coin.balanceOf(carol), 3 ether);
    }

    /// Any split, any amounts, any order of claims: every heir gets their share, the fee is right, nothing is left.
    function testFuzz_everythingAddsUp(uint16 a, uint16 b, uint96 hype, uint96 coins, bool carolFirst) public {
        a = uint16(bound(a, 1, 9998));
        b = uint16(bound(b, 1, 9999 - a));
        hype = uint96(bound(hype, 1, 1000 ether));
        coins = uint96(bound(coins, 1, 1_000_000 ether));
        address[] memory h = new address[](3);
        uint16[] memory s = new uint16[](3);
        (h[0], h[1], h[2]) = (bob, carol, dave);
        (s[0], s[1], s[2]) = (a, b, 10_000 - a - b);
        vm.startPrank(alice);
        uint256 id = heir.create{value: hype}(h, s, PERIOD, "");
        heir.depositToken(id, address(coin), coins);
        vm.stopPrank();
        vm.warp(block.timestamp + PERIOD);

        uint256[3] memory expected;
        for (uint256 i; i < 3; ++i) {
            (, uint256[] memory due) = heir.dueTo(id, h[i]);
            expected[i] = due[1];
        }
        address[3] memory order = carolFirst ? [carol, dave, bob] : [bob, carol, dave];
        for (uint256 i; i < 3; ++i) {
            (, uint256[] memory due) = heir.dueTo(id, order[i]);
            vm.prank(order[i]);
            heir.claim(id, _both(address(coin)));
            assertEq(order[i].balance, due[0]);
            assertEq(coin.balanceOf(order[i]), due[1]);
        }
        assertEq(bob.balance + carol.balance + dave.balance + address(vault).balance, hype);
        assertEq(coin.balanceOf(bob) + coin.balanceOf(carol) + coin.balanceOf(dave), coins);
        assertEq(address(heir).balance, 0);
        assertEq(coin.balanceOf(address(heir)), 0);
        // Rounding dust only ever goes to the last to claim, never more than a few wei.
        for (uint256 i; i < 3; ++i) assertApproxEqAbs(coin.balanceOf(h[i]), expected[i], 2);
        assertApproxEqAbs(address(vault).balance, uint256(hype) / 100, 3);
    }

    function _ids(uint256 id) internal pure returns (uint256[] memory x) {
        x = new uint256[](1);
        x[0] = id;
    }
}
