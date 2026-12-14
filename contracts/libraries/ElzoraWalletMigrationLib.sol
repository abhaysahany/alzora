// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IElzora} from "../interfaces/IElzora.sol";

/**
 * @title ElzoraWalletMigrationLib
 * @notice External delegatecall library keeping ElzoraMain well under the 24,576-byte EIP-170 limit.
 */
library ElzoraWalletMigrationLib {
    function validateMigrationTarget(
        mapping(uint256 => address) storage memberIdToAddress,
        mapping(address => IElzora.UserProfile) storage users,
        mapping(address => uint256) storage addressToMemberId,
        mapping(address => uint256) storage userGlobalMatrixId,
        mapping(address => bool) storage isAuthorizedGateway,
        address mainAddr,
        address gatewayAddr,
        uint256 memberId,
        address newWallet
    ) external view returns (address oldWallet) {
        if (memberId == 0) revert IElzora.InvalidParameters();
        if (newWallet == address(0)) revert IElzora.ZeroAddress();

        oldWallet = memberIdToAddress[memberId];
        if (oldWallet == address(0) || !users[oldWallet].isRegistered) revert IElzora.UserNotRegistered();
        if (newWallet == oldWallet) revert IElzora.InvalidParameters();
        if (newWallet == mainAddr || newWallet == gatewayAddr || isAuthorizedGateway[newWallet]) {
            revert IElzora.InvalidParameters();
        }
        if (
            users[newWallet].isRegistered ||
            addressToMemberId[newWallet] != 0 ||
            userGlobalMatrixId[newWallet] != 0
        ) {
            revert IElzora.AlreadyRegistered();
        }
    }

    function setMemberId(
        mapping(uint256 => address) storage memberIdToAddress,
        mapping(address => uint256) storage addressToMemberId,
        address user,
        uint256 memberId
    ) external {
        if (user == address(0)) revert IElzora.ZeroAddress();
        uint256 oldId = addressToMemberId[user];
        if (oldId > 0) delete memberIdToAddress[oldId];
        if (memberId > 0) {
            memberIdToAddress[memberId] = user;
            addressToMemberId[user] = memberId;
            emit IElzora.MemberIdAssigned(user, memberId);
        } else {
            delete addressToMemberId[user];
        }
    }

    function migrateCoreAccount(
        mapping(address => IElzora.UserProfile) storage users,
        mapping(address => IElzora.IncomeBreakdown) storage incomes,
        mapping(address => address[]) storage directReferrals,
        mapping(address => bool) storage isExemptFromDirects,
        mapping(address => uint256) storage pendingIncomeDeduction,
        mapping(address => mapping(uint256 => uint256)) storage userDailyPairs,
        mapping(uint256 => address) storage memberIdToAddress,
        mapping(address => uint256) storage addressToMemberId,
        mapping(address => address) storage walletMigratedTo,
        uint256 today,
        uint256 memberId,
        address oldWallet,
        address newWallet
    ) external {
        IElzora.UserProfile memory u = users[oldWallet];
        u.userAddress = newWallet;
        users[newWallet] = u;
        delete users[oldWallet];

        if (u.parent != address(0)) {
            if (users[u.parent].leftChild == oldWallet) {
                users[u.parent].leftChild = newWallet;
            }
            if (users[u.parent].rightChild == oldWallet) {
                users[u.parent].rightChild = newWallet;
            }
        }
        if (u.leftChild != address(0)) {
            users[u.leftChild].parent = newWallet;
        }
        if (u.rightChild != address(0)) {
            users[u.rightChild].parent = newWallet;
        }

        address[] storage oldDirects = directReferrals[oldWallet];
        address[] storage newDirects = directReferrals[newWallet];
        for (uint256 i = 0; i < oldDirects.length; i++) {
            address childRef = oldDirects[i];
            newDirects.push(childRef);
            if (users[childRef].sponsor == oldWallet) {
                users[childRef].sponsor = newWallet;
            }
        }
        delete directReferrals[oldWallet];

        if (u.sponsor != address(0)) {
            address[] storage sponsorDirects = directReferrals[u.sponsor];
            for (uint256 i = 0; i < sponsorDirects.length; i++) {
                if (sponsorDirects[i] == oldWallet) {
                    sponsorDirects[i] = newWallet;
                    break;
                }
            }
        }

        incomes[newWallet] = incomes[oldWallet];
        delete incomes[oldWallet];

        if (isExemptFromDirects[oldWallet]) {
            isExemptFromDirects[newWallet] = true;
            delete isExemptFromDirects[oldWallet];
        }
        if (pendingIncomeDeduction[oldWallet] > 0) {
            pendingIncomeDeduction[newWallet] = pendingIncomeDeduction[oldWallet];
            delete pendingIncomeDeduction[oldWallet];
        }
        if (userDailyPairs[oldWallet][today] > 0) {
            userDailyPairs[newWallet][today] = userDailyPairs[oldWallet][today];
            delete userDailyPairs[oldWallet][today];
        }

        memberIdToAddress[memberId] = newWallet;
        addressToMemberId[newWallet] = memberId;
        delete addressToMemberId[oldWallet];
        walletMigratedTo[oldWallet] = newWallet;
    }

    function migratePoolsAndMatrix(
        mapping(address => uint256) storage userGlobalMatrixId,
        address[] storage globalMatrixUsers,
        mapping(address => uint256[]) storage userGlobalClubEntries,
        IElzora.GlobalClubEntryInfo[] storage globalClubEntries,
        mapping(address => uint256) storage userGlobalClubTotalCycles,
        mapping(address => mapping(uint256 => uint256)) storage userClubProgress,
        mapping(address => mapping(uint256 => bool)) storage userRankCompleted,
        mapping(address => mapping(uint256 => bool)) storage hasClaimedMilestone,
        mapping(uint256 => mapping(address => uint256)) storage weeklyDirectCount,
        mapping(uint256 => mapping(address => bool)) storage hasReceivedWeeklyReward,
        mapping(uint256 => mapping(address => bool)) storage isWeeklyQualifier,
        mapping(uint256 => address[]) storage weeklyQualifiers,
        mapping(address => bool) storage isChampionMember,
        address[] storage championMembers,
        mapping(uint256 => mapping(address => bool)) storage hasReceivedChampionMonth,
        mapping(uint256 => address[]) storage globalClubPoolNodes,
        uint256 currWeek,
        uint256 currMonth,
        address oldWallet,
        address newWallet
    ) external {
        uint256 gmId = userGlobalMatrixId[oldWallet];
        if (gmId > 0) {
            globalMatrixUsers[gmId] = newWallet;
            userGlobalMatrixId[newWallet] = gmId;
            delete userGlobalMatrixId[oldWallet];
        }

        uint256[] storage oldGc = userGlobalClubEntries[oldWallet];
        uint256[] storage newGc = userGlobalClubEntries[newWallet];
        for (uint256 i = 0; i < oldGc.length; i++) {
            uint256 entryId = oldGc[i];
            newGc.push(entryId);
            if (entryId < globalClubEntries.length && globalClubEntries[entryId].user == oldWallet) {
                globalClubEntries[entryId].user = newWallet;
            }
        }
        delete userGlobalClubEntries[oldWallet];

        if (userGlobalClubTotalCycles[oldWallet] > 0) {
            userGlobalClubTotalCycles[newWallet] = userGlobalClubTotalCycles[oldWallet];
            delete userGlobalClubTotalCycles[oldWallet];
        }

        for (uint256 r = 0; r < 8; r++) {
            if (userClubProgress[oldWallet][r] > 0) {
                userClubProgress[newWallet][r] = userClubProgress[oldWallet][r];
                delete userClubProgress[oldWallet][r];
            }
            if (userRankCompleted[oldWallet][r]) {
                userRankCompleted[newWallet][r] = true;
                delete userRankCompleted[oldWallet][r];
            }
        }

        for (uint256 m = 0; m < 27; m++) {
            if (hasClaimedMilestone[oldWallet][m]) {
                hasClaimedMilestone[newWallet][m] = true;
                delete hasClaimedMilestone[oldWallet][m];
            }
        }

        for (uint256 e = 0; e <= currWeek; e++) {
            if (weeklyDirectCount[e][oldWallet] > 0) {
                weeklyDirectCount[e][newWallet] = weeklyDirectCount[e][oldWallet];
                delete weeklyDirectCount[e][oldWallet];
            }
            if (hasReceivedWeeklyReward[e][oldWallet]) {
                hasReceivedWeeklyReward[e][newWallet] = true;
                delete hasReceivedWeeklyReward[e][oldWallet];
            }
            if (isWeeklyQualifier[e][oldWallet]) {
                isWeeklyQualifier[e][newWallet] = true;
                delete isWeeklyQualifier[e][oldWallet];
                address[] storage qualifiers = weeklyQualifiers[e];
                for (uint256 q = 0; q < qualifiers.length; q++) {
                    if (qualifiers[q] == oldWallet) {
                        qualifiers[q] = newWallet;
                        break;
                    }
                }
            }
        }

        if (isChampionMember[oldWallet]) {
            isChampionMember[newWallet] = true;
            delete isChampionMember[oldWallet];
            for (uint256 c = 0; c < championMembers.length; c++) {
                if (championMembers[c] == oldWallet) {
                    championMembers[c] = newWallet;
                    break;
                }
            }
        }

        for (uint256 mo = 0; mo <= currMonth; mo++) {
            if (hasReceivedChampionMonth[mo][oldWallet]) {
                hasReceivedChampionMonth[mo][newWallet] = true;
                delete hasReceivedChampionMonth[mo][oldWallet];
            }
        }

        for (uint256 r = 0; r < 8; r++) {
            address[] storage nodes = globalClubPoolNodes[r];
            for (uint256 i = 0; i < nodes.length; i++) {
                if (nodes[i] == oldWallet) {
                    nodes[i] = newWallet;
                }
            }
        }
    }
}
