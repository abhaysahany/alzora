import { network } from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

const PROXY_ADDRESS = "0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C";
const TARGET_LEADER = "0xe97215Fcc9af1A9aF63fE66D1fB5d83A51ce258D"; // ELZ84254 (Level 0)
const L2_FOURTH_NODE = "0xe696aE7D9F069ee958637c0bC8BC805F1219207F"; // ELZ88348 (Level 2)

async function main() {
  const { ethers } = await network.create({ network: "bscMainnet" });
  const [owner] = await ethers.getSigners();
  console.log("Owner:", owner.address);

  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? ethers.parseUnits("3", "gwei");
  console.log("Gas Price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const ElzoraMain = await ethers.getContractFactory("ElzoraMain");
  const contract = ElzoraMain.attach(PROXY_ADDRESS) as any;

  console.log("\n--- BEFORE SYNC ---");
  console.log(
    "0xe972 R1:", (await contract.getUserClubProgress(TARGET_LEADER, 0)).toString(),
    "R2:", (await contract.getUserClubProgress(TARGET_LEADER, 1)).toString()
  );
  console.log(
    "0xe696 R1:", (await contract.getUserClubProgress(L2_FOURTH_NODE, 0)).toString(),
    "R2:", (await contract.getUserClubProgress(L2_FOURTH_NODE, 1)).toString()
  );

  // 1. Sync 0xe97215Fc: Starter completed (2/2), Leader progress 3/4 (Rank 2)
  console.log("\nSyncing 0xe97215Fc -> Starter 2/2 (true), Leader 3/4 (false)...");
  const tx1 = await contract.setMemberClubState(TARGET_LEADER, 2, 2, true, 3, false, { gasPrice });
  console.log("Tx1 sent:", tx1.hash);
  await tx1.wait();
  console.log("Tx1 confirmed!");

  // 2. Sync 0xe696aE7D: Starter progress 1/2 (false, reflecting LeftChild 0xa503), Leader 0/4 (Rank 1)
  console.log("\nSyncing 0xe696aE7D -> Starter 1/2 (false), Leader 0/4 (false)...");
  const tx2 = await contract.setMemberClubState(L2_FOURTH_NODE, 1, 1, false, 0, false, { gasPrice });
  console.log("Tx2 sent:", tx2.hash);
  await tx2.wait();
  console.log("Tx2 confirmed!");

  console.log("\n--- AFTER SYNC ---");
  console.log(
    "0xe972 R1:", (await contract.getUserClubProgress(TARGET_LEADER, 0)).toString(),
    "Done:", await contract.userRankCompleted(TARGET_LEADER, 0),
    "| R2:", (await contract.getUserClubProgress(TARGET_LEADER, 1)).toString(),
    "Done:", await contract.userRankCompleted(TARGET_LEADER, 1)
  );
  console.log(
    "0xe696 R1:", (await contract.getUserClubProgress(L2_FOURTH_NODE, 0)).toString(),
    "Done:", await contract.userRankCompleted(L2_FOURTH_NODE, 0),
    "| R2:", (await contract.getUserClubProgress(L2_FOURTH_NODE, 1)).toString(),
    "Done:", await contract.userRankCompleted(L2_FOURTH_NODE, 1)
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
