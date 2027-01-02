// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DepositReceiver} from "./DepositReceiver.sol";

/**
 * @title DepositFactory
 * @notice Deploys EIP-1167 minimal proxies of DepositReceiver with CREATE2.
 *         Salt is typically keccak256(storeId, orderId). Predict addresses off-chain
 *         with the same implementation + salt before the clone exists (counterfactual deposits).
 *
 * @dev CREATE2 address prefix differs by VM:
 *      - Ethereum / EVM: 0xff (EIP-1014)
 *      - Tron / TVM:     0x41 (TIP-26)
 *      This factory is for CryptoPayServer Tron deposits and MUST use 0x41 so
 *      predictDeposit matches the TVM create2 opcode. Do not deploy this bytecode on EVM
 *      without switching the prefix back to 0xff.
 */
contract DepositFactory {
    address public immutable implementation;
    address public treasury;

    event TreasuryUpdated(address indexed treasury);
    event DepositDeployed(address indexed deposit, bytes32 indexed salt, address indexed treasury);

    constructor(address implementation_, address treasury_) {
        require(implementation_ != address(0), "impl=0");
        require(treasury_ != address(0), "treasury=0");
        implementation = implementation_;
        treasury = treasury_;
    }

    function setTreasury(address treasury_) external {
        require(msg.sender == treasury, "not treasury");
        require(treasury_ != address(0), "treasury=0");
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
    }

    function predictDeposit(bytes32 salt) public view returns (address predicted) {
        bytes20 targetBytes = bytes20(implementation);
        // Tron TVM CREATE2 preimage uses 0x41 (not Ethereum's 0xff). See TIP-26.
        bytes32 hash = keccak256(
            abi.encodePacked(
                bytes1(0x41),
                address(this),
                salt,
                keccak256(
                    abi.encodePacked(
                        hex"3d602d80600a3d3981f3363d3d373d3d3d363d73",
                        targetBytes,
                        hex"5af43d82803e903d91602b57fd5bf3"
                    )
                )
            )
        );
        predicted = address(uint160(uint256(hash)));
    }

    function deployDeposit(bytes32 salt) external returns (address deposit) {
        address predicted = predictDeposit(salt);
        uint256 codeSize;
        assembly {
            codeSize := extcodesize(predicted)
        }
        if (codeSize == 0) {
            bytes20 targetBytes = bytes20(implementation);
            assembly {
                let clone := mload(0x40)
                mstore(
                    clone,
                    0x3d602d80600a3d3981f3363d3d373d3d3d363d73000000000000000000000000
                )
                mstore(add(clone, 0x14), targetBytes)
                mstore(
                    add(clone, 0x28),
                    0x5af43d82803e903d91602b57fd5bf30000000000000000000000000000000000
                )
                deposit := create2(0, clone, 0x37, salt)
            }
            require(deposit != address(0), "create2 failed");
            require(deposit == predicted, "address mismatch");
            DepositReceiver(payable(deposit)).initialize(treasury);
            emit DepositDeployed(deposit, salt, treasury);
            return deposit;
        }
        return predicted;
    }
}
