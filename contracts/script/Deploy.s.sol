// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {HeirFeeVault} from "../src/HeirFeeVault.sol";
import {Heir} from "../src/Heir.sol";

/**
 * Deploys Heir on Elysium mainnet: the fee vault and the wills contract. The fee on HYPE paid to heirs is FEE_BPS (1%).
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (HeirFeeVault vault, Heir heir) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new HeirFeeVault(owner, treasury);
        heir = new Heir(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(100))));
        vm.stopBroadcast();
        console2.log("HeirFeeVault:", address(vault));
        console2.log("Heir:        ", address(heir));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
