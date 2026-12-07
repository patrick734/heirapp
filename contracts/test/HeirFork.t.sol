// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HeirFeeVault} from "../src/HeirFeeVault.sol";
import {Heir} from "../src/Heir.sol";

/// A will holding HYPE and real $ROOM on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract HeirFork -vv
contract HeirForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_roomWill() public {
        HeirFeeVault vault = new HeirFeeVault(address(this), makeAddr("treasury"));
        Heir heir = new Heir(address(this), payable(address(vault)), 100);
        address owner = makeAddr("owner");
        address kid1 = makeAddr("kid1");
        address kid2 = makeAddr("kid2");
        deal(ROOM, owner, 10_000_000 ether);
        vm.deal(owner, 3 ether);

        address[] memory heirs = new address[](2);
        uint16[] memory shares = new uint16[](2);
        (heirs[0], heirs[1], shares[0], shares[1]) = (kid1, kid2, 6000, 4000);
        vm.startPrank(owner);
        uint256 id = heir.create{value: 2 ether}(heirs, shares, 90 days, "Kids");
        IERC20(ROOM).approve(address(heir), 10_000_000 ether);
        heir.depositToken(id, ROOM, 10_000_000 ether);
        vm.stopPrank();

        // The owner checks in after 60 days; 90 days later still nothing, then it's due.
        vm.warp(block.timestamp + 60 days);
        vm.prank(owner);
        heir.checkIn(_one(id));
        vm.warp(block.timestamp + 90 days);
        assertTrue(heir.isDue(id));

        address[] memory assets = new address[](2);
        assets[1] = ROOM;
        vm.prank(kid2);
        heir.claim(id, assets);
        vm.prank(kid1);
        heir.claim(id, assets);

        assertEq(IERC20(ROOM).balanceOf(kid1), 6_000_000 ether);
        assertEq(IERC20(ROOM).balanceOf(kid2), 4_000_000 ether);
        assertEq(kid1.balance, 1.188 ether);
        assertEq(kid2.balance, 0.792 ether);
        assertEq(address(vault).balance, 0.02 ether);
        assertEq(IERC20(ROOM).balanceOf(address(heir)), 0);
        assertEq(address(heir).balance, 0);
        console2.log("kid1 got 6M ROOM and 1.188 HYPE, kid2 4M ROOM and 0.792 HYPE; vault 0.02 HYPE");
    }

    function _one(uint256 id) internal pure returns (uint256[] memory x) {
        x = new uint256[](1);
        x[0] = id;
    }
}
