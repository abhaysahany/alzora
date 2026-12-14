// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IElzora} from "../interfaces/IElzora.sol";

/**
 * @title ElzoraGlobalClubLib
 * @notice Implements 8 Separate Global Pool Trees (Top-to-Bottom, Left-to-Right per rank 0..7):
 *         Pool 1 (Starter: 2/node) -> Pool 2 (Leader: 4/node) -> ... -> Pool 8 (Legend: 256/node).
 */
library ElzoraGlobalClubLib {
    function enterGlobalClubPool(
        mapping(uint256 => address[]) storage globalClubPoolNodes,
        uint256[8] storage globalClubPoolHead,
        mapping(address => IElzora.UserProfile) storage users,
        mapping(address => mapping(uint256 => uint256)) storage userClubProgress,
        mapping(address => mapping(uint256 => bool)) storage userRankCompleted,
        IElzora.ClubRankConfig[8] storage clubRanks,
        address initialEntrant
    ) external returns (address[8] memory winners, uint256[8] memory rankIndices, uint256 completionCount) {
        return
            _enterGlobalClubPool(
                globalClubPoolNodes,
                globalClubPoolHead,
                users,
                userClubProgress,
                userRankCompleted,
                clubRanks,
                initialEntrant
            );
    }

    function _enterGlobalClubPool(
        mapping(uint256 => address[]) storage globalClubPoolNodes,
        uint256[8] storage globalClubPoolHead,
        mapping(address => IElzora.UserProfile) storage users,
        mapping(address => mapping(uint256 => uint256)) storage userClubProgress,
        mapping(address => mapping(uint256 => bool)) storage userRankCompleted,
        IElzora.ClubRankConfig[8] storage clubRanks,
        address initialEntrant
    ) internal returns (address[8] memory winners, uint256[8] memory rankIndices, uint256 completionCount) {
        if (initialEntrant == address(0)) return (winners, rankIndices, 0);

        address[8] memory pendingUser;
        bool[8] memory hasPending;
        pendingUser[0] = initialEntrant;
        hasPending[0] = true;

        for (uint256 r = 0; r < 8; r++) {
            if (!hasPending[r]) break;

            address entrant = pendingUser[r];
            globalClubPoolNodes[r].push(entrant);

            if (globalClubPoolNodes[r].length <= 1) continue;

            uint256 headIdx = globalClubPoolHead[r];
            if (headIdx >= globalClubPoolNodes[r].length) continue;

            address headUser = globalClubPoolNodes[r][headIdx];
            if (headUser == address(0) || headUser == entrant || userRankCompleted[headUser][r]) {
                continue;
            }

            userClubProgress[headUser][r]++;
            uint256 req = clubRanks[r].requiredMembers;

            if (req > 0 && userClubProgress[headUser][r] >= req) {
                userRankCompleted[headUser][r] = true;
                if (users[headUser].currentRank < r + 2) {
                    users[headUser].currentRank = r + 2;
                }
                globalClubPoolHead[r] = headIdx + 1;

                winners[completionCount] = headUser;
                rankIndices[completionCount] = r;
                completionCount++;

                if (r < 7) {
                    pendingUser[r + 1] = headUser;
                    hasPending[r + 1] = true;
                }
            }
        }
    }

    function syncGlobalClubPoolState(
        mapping(uint256 => address[]) storage globalClubPoolNodes,
        uint256[8] storage globalClubPoolHead,
        mapping(address => IElzora.UserProfile) storage users,
        mapping(address => mapping(uint256 => uint256)) storage userClubProgress,
        mapping(address => mapping(uint256 => bool)) storage userRankCompleted,
        IElzora.ClubRankConfig[8] storage clubRanks,
        address[] calldata orderedUsers
    ) external {
        for (uint256 r = 0; r < 8; r++) {
            delete globalClubPoolNodes[r];
            globalClubPoolHead[r] = 0;
        }

        for (uint256 i = 0; i < orderedUsers.length; i++) {
            address u = orderedUsers[i];
            if (u == address(0)) continue;
            users[u].currentRank = 1;
            for (uint256 r = 0; r < 8; r++) {
                if (userClubProgress[u][r] != 0) delete userClubProgress[u][r];
                if (userRankCompleted[u][r]) delete userRankCompleted[u][r];
            }
        }

        for (uint256 i = 0; i < orderedUsers.length; i++) {
            address u = orderedUsers[i];
            if (u == address(0) || !users[u].isRegistered) continue;
            _enterGlobalClubPool(
                globalClubPoolNodes,
                globalClubPoolHead,
                users,
                userClubProgress,
                userRankCompleted,
                clubRanks,
                u
            );
        }
    }
}
