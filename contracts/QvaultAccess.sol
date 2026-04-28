// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title QvaultAccess
 * @dev Smart contract for managing access to Qvault documents via Polygon.
 */
contract QvaultAccess {
    struct Document {
        address owner;
        uint256 maxViews;
        uint256 currentViews;
        uint256 expirationTimestamp;
        bool isActive;
    }

    mapping(string => Document) public documents;

    event DocumentCreated(string cid, address owner, uint256 maxViews, uint256 expirationTimestamp);
    event AccessRequested(string cid, address requester, uint256 currentViews);
    event AccessRevoked(string cid);

    modifier onlyOwner(string memory cid) {
        require(documents[cid].owner == msg.sender, "Qvault: Not the document owner");
        _;
    }

    modifier documentExists(string memory cid) {
        require(documents[cid].owner != address(0), "Qvault: Document does not exist");
        _;
    }

    /**
     * @dev Initialize access rules for a newly uploaded IPFS document.
     */
    function createDocumentAccess(string memory cid, uint256 _maxViews, uint256 _expiration) external {
        require(documents[cid].owner == address(0), "Qvault: Document already exists");
        require(_maxViews > 0, "Qvault: Max views must be greater than 0");
        require(_expiration > block.timestamp, "Qvault: Expiration must be in the future");

        documents[cid] = Document({
            owner: msg.sender,
            maxViews: _maxViews,
            currentViews: 0,
            expirationTimestamp: _expiration,
            isActive: true
        });

        emit DocumentCreated(cid, msg.sender, _maxViews, _expiration);
    }

    /**
     * @dev Called by the viewer to request access. Reverts if limits are reached.
     */
    function requestAccess(string memory cid) external documentExists(cid) returns (bool) {
        Document storage doc = documents[cid];
        
        require(doc.isActive, "Qvault: Access burned or revoked");
        require(doc.currentViews < doc.maxViews, "Qvault: View limit reached");
        require(block.timestamp < doc.expirationTimestamp, "Qvault: Link expired");

        doc.currentViews += 1;

        // Auto-burn access if limit is reached
        if (doc.currentViews >= doc.maxViews) {
            doc.isActive = false;
        }

        emit AccessRequested(cid, msg.sender, doc.currentViews);
        return true;
    }

    /**
     * @dev Owner can manually revoke access at any time.
     */
    function revokeAccess(string memory cid) external documentExists(cid) onlyOwner(cid) {
        require(documents[cid].isActive, "Qvault: Document is already inactive");
        documents[cid].isActive = false;
        
        emit AccessRevoked(cid);
    }
}
