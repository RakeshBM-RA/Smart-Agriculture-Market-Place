// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title AgriSmartTransactionLedger
 * @notice Immutable, privacy-preserving audit ledger for AgriSmart marketplace transactions.
 * @dev Deployed on Polygon Amoy testnet / EVM-compatible chains.
 *      Only authorized backend signers can record or update transaction states.
 *      Zero PII (Personally Identifiable Information) or sensitive payment credentials stored on-chain.
 */
contract AgriSmartTransactionLedger {
    // Contract Owner / Authority
    address public owner;

    // Authorized backend recorder addresses (e.g. backend automated settlement workers)
    mapping(address => bool) public authorizedRecorders;

    // Transaction Record Structure
    struct TransactionRecord {
        string transactionReference;       // Canonical transaction ID (e.g. TXN-SAM-2026-XXXX)
        bytes32 orderReferenceHash;         // keccak256 hash of internal Order ID
        bytes32 paymentReferenceHash;       // keccak256 hash of Gateway Payment ID
        string buyerReference;             // Pseudonymous / privacy-preserving buyer reference
        string farmerReference;            // Pseudonymous / privacy-preserving farmer reference
        uint256 amount;                    // In smallest currency unit (e.g. INR Paise)
        string currency;                   // Currency identifier ("INR")
        string paymentMethodCategory;      // "UPI", "CARD", "NET_BANKING", "WALLET", "COD"
        uint256 timestamp;                 // Unix block execution timestamp
        string status;                     // "PAID", "REFUNDED", "PENDING", "CANCELLED"
        bytes32 recordHash;                // Canonical SHA-256 / Keccak256 record hash for tamper verification
        bool isRecorded;                   // Guard against duplicate recording
    }

    // Mapping from transaction reference string to record
    mapping(string => TransactionRecord) private transactions;

    // Array of all transaction references for chronological auditing
    string[] private transactionReferences;

    // Events
    event TransactionRecorded(
        string indexed transactionReference,
        bytes32 indexed recordHash,
        uint256 amount,
        string status,
        uint256 timestamp,
        address indexed recorder
    );

    event TransactionStatusUpdated(
        string indexed transactionReference,
        string previousStatus,
        string newStatus,
        bytes32 newRecordHash,
        uint256 timestamp,
        address indexed updatedBy
    );

    event RecorderAuthorizationChanged(address indexed recorder, bool isAuthorized);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    // Modifiers
    modifier onlyOwner() {
        require(msg.sender == owner, "AgriSmart: caller is not the owner");
        _;
    }

    modifier onlyAuthorized() {
        require(
            msg.sender == owner || authorizedRecorders[msg.sender],
            "AgriSmart: caller is not authorized to record transactions"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
        authorizedRecorders[msg.sender] = true;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    /**
     * @notice Authorize or revoke a backend recording wallet
     */
    function setAuthorizedRecorder(address recorder, bool authorized) external onlyOwner {
        require(recorder != address(0), "AgriSmart: invalid recorder address");
        authorizedRecorders[recorder] = authorized;
        emit RecorderAuthorizationChanged(recorder, authorized);
    }

    /**
     * @notice Transfer contract ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "AgriSmart: new owner is zero address");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
        authorizedRecorders[newOwner] = true;
    }

    /**
     * @notice Records a new completed marketplace transaction on the ledger
     */
    function recordTransaction(
        string calldata transactionReference,
        bytes32 orderReferenceHash,
        bytes32 paymentReferenceHash,
        string calldata buyerReference,
        string calldata farmerReference,
        uint256 amount,
        string calldata currency,
        string calldata paymentMethodCategory,
        string calldata status,
        bytes32 recordHash
    ) external onlyAuthorized returns (bool) {
        bytes memory txRefBytes = bytes(transactionReference);
        require(txRefBytes.length > 0, "AgriSmart: empty transaction reference");
        require(!transactions[transactionReference].isRecorded, "AgriSmart: duplicate transaction reference");
        require(recordHash != bytes32(0), "AgriSmart: invalid record hash");
        require(amount > 0, "AgriSmart: amount must be greater than zero");

        transactions[transactionReference] = TransactionRecord({
            transactionReference: transactionReference,
            orderReferenceHash: orderReferenceHash,
            paymentReferenceHash: paymentReferenceHash,
            buyerReference: buyerReference,
            farmerReference: farmerReference,
            amount: amount,
            currency: currency,
            paymentMethodCategory: paymentMethodCategory,
            timestamp: block.timestamp,
            status: status,
            recordHash: recordHash,
            isRecorded: true
        });

        transactionReferences.push(transactionReference);

        emit TransactionRecorded(
            transactionReference,
            recordHash,
            amount,
            status,
            block.timestamp,
            msg.sender
        );

        return true;
    }

    /**
     * @notice Update status of an existing transaction (e.g. REFUNDED)
     */
    function updateTransactionStatus(
        string calldata transactionReference,
        string calldata newStatus,
        bytes32 newRecordHash
    ) external onlyAuthorized returns (bool) {
        require(transactions[transactionReference].isRecorded, "AgriSmart: transaction does not exist");
        require(newRecordHash != bytes32(0), "AgriSmart: invalid new record hash");

        string memory prevStatus = transactions[transactionReference].status;
        transactions[transactionReference].status = newStatus;
        transactions[transactionReference].recordHash = newRecordHash;

        emit TransactionStatusUpdated(
            transactionReference,
            prevStatus,
            newStatus,
            newRecordHash,
            block.timestamp,
            msg.sender
        );

        return true;
    }

    /**
     * @notice Checks if a transaction reference exists on the blockchain ledger
     */
    function transactionExists(string calldata transactionReference) external view returns (bool) {
        return transactions[transactionReference].isRecorded;
    }

    /**
     * @notice Retrieves the full on-chain transaction record
     */
    function getTransaction(string calldata transactionReference)
        external
        view
        returns (
            string memory txRef,
            bytes32 orderRefHash,
            bytes32 paymentRefHash,
            string memory buyerRef,
            string memory farmerRef,
            uint256 amount,
            string memory currency,
            string memory paymentMethod,
            uint256 timestamp,
            string memory status,
            bytes32 recordHash
        )
    {
        require(transactions[transactionReference].isRecorded, "AgriSmart: transaction does not exist");
        TransactionRecord storage r = transactions[transactionReference];
        return (
            r.transactionReference,
            r.orderReferenceHash,
            r.paymentReferenceHash,
            r.buyerReference,
            r.farmerReference,
            r.amount,
            r.currency,
            r.paymentMethodCategory,
            r.timestamp,
            r.status,
            r.recordHash
        );
    }

    /**
     * @notice Cryptographically verifies that a claimed record hash matches the on-chain recorded hash
     */
    function verifyTransaction(string calldata transactionReference, bytes32 claimedRecordHash)
        external
        view
        returns (bool isValid, string memory status, uint256 timestamp, bytes32 onChainHash)
    {
        if (!transactions[transactionReference].isRecorded) {
            return (false, "NOT_FOUND", 0, bytes32(0));
        }

        TransactionRecord storage r = transactions[transactionReference];
        bool matches = (r.recordHash == claimedRecordHash);
        return (matches, r.status, r.timestamp, r.recordHash);
    }

    /**
     * @notice Returns total count of recorded transactions
     */
    function totalTransactionsCount() external view returns (uint256) {
        return transactionReferences.length;
    }

    /**
     * @notice Returns transaction reference by index for pagination
     */
    function getTransactionReferenceAt(uint256 index) external view returns (string memory) {
        require(index < transactionReferences.length, "AgriSmart: index out of bounds");
        return transactionReferences[index];
    }
}
