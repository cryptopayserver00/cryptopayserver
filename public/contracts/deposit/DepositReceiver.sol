// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title DepositReceiver
 * @notice Per-invoice deposit sink deployed via CREATE2 (clone). Holds TRX/ETH or TRC20/ERC20
 *         until the treasury sweeps. Compatible with TVM (Tron) and EVM.
 */
contract DepositReceiver {
    address public treasury;
    bool public initialized;

    event Initialized(address indexed treasury);
    event SweptToken(address indexed token, address indexed to, uint256 amount);
    event SweptNative(address indexed to, uint256 amount);

    function initialize(address treasury_) external {
        require(!initialized, "already initialized");
        require(treasury_ != address(0), "treasury=0");
        initialized = true;
        treasury = treasury_;
        emit Initialized(treasury_);
    }

    function sweepToken(address token, uint256 amount) external {
        require(msg.sender == treasury, "not treasury");
        require(token != address(0), "token=0");
        uint256 bal = IERC20(token).balanceOf(address(this));
        uint256 sendAmount = amount == 0 ? bal : amount;
        require(sendAmount > 0 && sendAmount <= bal, "bad amount");
        require(IERC20(token).transfer(treasury, sendAmount), "transfer failed");
        emit SweptToken(token, treasury, sendAmount);
    }

    function sweepNative(uint256 amount) external {
        require(msg.sender == treasury, "not treasury");
        uint256 bal = address(this).balance;
        uint256 sendAmount = amount == 0 ? bal : amount;
        require(sendAmount > 0 && sendAmount <= bal, "bad amount");
        (bool ok, ) = payable(treasury).call{value: sendAmount}("");
        require(ok, "native transfer failed");
        emit SweptNative(treasury, sendAmount);
    }

    receive() external payable {}
}
