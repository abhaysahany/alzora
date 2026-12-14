import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("ELZORA - 8 Separate Global Club Pool Trees", function () {
  async function deployFixture() {
    const signers = await ethers.getSigners();
    const [deployer, root, treasury, ...rest] = signers;

    const mockUSDT = (await ethers.deployContract("TestToken")) as any;
    const migLib = await ethers.deployContract("ElzoraWalletMigrationLib");
    const clubLib = await ethers.deployContract("ElzoraGlobalClubLib");
    const ElzoraMainFactory = await ethers.getContractFactory("ElzoraMain", {
      libraries: {
        ElzoraWalletMigrationLib: await migLib.getAddress(),
        ElzoraGlobalClubLib: await clubLib.getAddress(),
      },
    });
    const impl = await ElzoraMainFactory.deploy();
    const initData = impl.interface.encodeFunctionData("initialize", [
      deployer.address,
      await mockUSDT.getAddress(),
      treasury.address,
      root.address,
    ]);
    const proxy = await ethers.deployContract("ElzoraProxy", [await impl.getAddress(), initData]);
    const elzoraMain = ElzoraMainFactory.attach(await proxy.getAddress()) as any;

    const gateway = (await ethers.deployContract("ElzoraGateway", [
      await elzoraMain.getAddress(),
    ])) as any;
    await elzoraMain.connect(deployer).setGatewayContract(await gateway.getAddress());

    // Configure Rank 0 (Starter: 2, $10 net) & Rank 1 (Leader: 4, $26 net) & Rank 2 (Achiever: 8, $120 net + $24 sponsor)
    await elzoraMain.connect(deployer).setClubRank(0, "Starter", 2, 24, 14, 0, 10);
    await elzoraMain.connect(deployer).setClubRank(1, "Leader", 4, 56, 30, 0, 26);
    await elzoraMain.connect(deployer).setClubRank(2, "Achiever", 8, 240, 96, 24, 120);

    const mintAmt = ethers.parseUnits("1000", 6);
    for (const s of signers) {
      await mockUSDT.mint(s.address, mintAmt);
      await mockUSDT.connect(s).approve(await elzoraMain.getAddress(), ethers.MaxUint256);
      await mockUSDT.connect(s).approve(await gateway.getAddress(), ethers.MaxUint256);
    }

    return { deployer, root, treasury, users: rest, elzoraMain, gateway };
  }

  it("places users into separate Global Pool Trees per Rank regardless of personal binary leg", async function () {
    const { root, users, elzoraMain, gateway } = await networkHelpers.loadFixture(deployFixture);

    // Register 11 users ALL on Left leg under root (1-sided personal tree!)
    // Total users = 12 (root + 11):
    // Pool 0 (Starter, 2/node): #1..#5 complete Starter ($10 each) and enter Pool 1 (Leader)
    // Pool 1 (Leader, 4/node): #1 (root) is Leader #1, receives #2,#3,#4,#5 (4/4) -> completes Leader ($26) & enters Pool 2 (Achiever)!
    let prev = root.address;
    for (let i = 0; i < 11; i++) {
      await gateway.connect(users[i]).register(prev, prev, 1);
      prev = users[i].address;
    }

    const pool0 = await elzoraMain.getGlobalClubPoolNodes(0);
    const pool1 = await elzoraMain.getGlobalClubPoolNodes(1);
    const pool2 = await elzoraMain.getGlobalClubPoolNodes(2);

    expect(pool0.length).to.equal(12);
    expect(pool1.length).to.equal(5); // root + users[0..3]
    expect(pool2.length).to.equal(1); // root

    // Root completed Starter ($10) + Leader ($26) = $36 clubIncome
    const rootInc = await gateway.getIncomeBreakdown(root.address);
    expect(rootInc.clubIncome).to.equal(ethers.parseUnits("36", 6));
    expect(await gateway.userRankCompleted(root.address, 0)).to.be.true;
    expect(await gateway.userRankCompleted(root.address, 1)).to.be.true;

    // users[0..3] (global IDs #2..#5) each completed Starter ($10) and are inside Leader Pool
    for (let i = 0; i < 4; i++) {
      const inc = await gateway.getIncomeBreakdown(users[i].address);
      expect(inc.clubIncome).to.equal(ethers.parseUnits("10", 6));
      expect(await gateway.userRankCompleted(users[i].address, 0)).to.be.true;
    }
    // users[4] (global ID #6) has 1/2 Starter (from user #12)
    expect(await gateway.userClubProgress(users[4].address, 0)).to.equal(1n);
    expect(await gateway.userRankCompleted(users[4].address, 0)).to.be.false;
  });

  it("syncGlobalClubPoolState resets and replays orderedUsers cleanly and stays wallet-migration compatible", async function () {
    const { deployer, root, users, elzoraMain, gateway } = await networkHelpers.loadFixture(deployFixture);

    const ordered = [root.address];
    for (let i = 0; i < 11; i++) {
      await gateway.connect(users[i]).register(root.address, root.address, 1);
      ordered.push(users[i].address);
    }

    // Corrupt a rank manually via legacy setter to simulate old personal state, then replay
    await elzoraMain.connect(deployer).setMemberClubState(users[8].address, 2, 2, true, 0, false);
    await elzoraMain.connect(deployer).syncGlobalClubPoolState(ordered);

    expect(await gateway.userRankCompleted(users[8].address, 0)).to.be.false;
    expect(await gateway.userClubProgress(users[8].address, 0)).to.equal(0n);
    expect((await elzoraMain.getGlobalClubPoolNodes(0)).length).to.equal(12);
    expect((await elzoraMain.getGlobalClubPoolNodes(1)).length).to.equal(5);
    expect((await elzoraMain.getGlobalClubPoolNodes(2)).length).to.equal(1);

    // Wallet migration updates globalClubPoolNodes too
    const mId = await gateway.getMemberId(users[0].address);
    const freshWallet = users[14];
    await elzoraMain.connect(deployer).changeUserWalletByMemberId(mId, freshWallet.address);
    const pool0After = await elzoraMain.getGlobalClubPoolNodes(0);
    const pool1After = await elzoraMain.getGlobalClubPoolNodes(1);
    expect(pool0After.includes(freshWallet.address)).to.be.true;
    expect(pool0After.includes(users[0].address)).to.be.false;
    expect(pool1After.includes(freshWallet.address)).to.be.true;
  });
});
