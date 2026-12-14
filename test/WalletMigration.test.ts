import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("ELZORA - Admin Wallet Migration by Member ID", function () {
  async function deployFixture() {
    const signers = await ethers.getSigners();
    const [deployer, root, treasury, u1, u2, u3, u4, u5, u6, freshWallet, freshRootWallet] = signers;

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

    // Configure basic Club Rank 0 (Starter) & Milestone 0 ($25) so club + milestone paths trigger
    await elzoraMain.connect(deployer).setClubRank(0, "Starter", 2, 35, 25, 0, 10);
    await elzoraMain.connect(deployer).setLifetimeMilestone(0, 1, 1, 25);

    const initialMint = ethers.parseUnits("5000", 6);
    for (const s of signers) {
      await mockUSDT.mint(s.address, initialMint);
      await mockUSDT.connect(s).approve(await elzoraMain.getAddress(), ethers.MaxUint256);
      await mockUSDT.connect(s).approve(await gateway.getAddress(), ethers.MaxUint256);
    }

    // Assign Root Member ID 10001
    await elzoraMain.connect(deployer).setMemberId(root.address, 10001);

    // Build tree under u1 (sponsor = root, Left child of root):
    // u2 (sponsor = u1, Left of u1)
    // u3 (sponsor = u1, Right of u1)
    // u4 (sponsor = u1, Left of u2) -> gives u1 3 weekly directs (qualifies for Weekly Pool!)
    // u5 (sponsor = u2, Right of u3) -> triggers extra binary volume
    await gateway.connect(u1).register(root.address, root.address, 1);
    await gateway.connect(u2).register(u1.address, u1.address, 1);
    await gateway.connect(u3).register(u1.address, u1.address, 2);
    await gateway.connect(u4).register(u1.address, u2.address, 1);
    await gateway.connect(u5).register(u2.address, u3.address, 2);

    // u1 joins Global Club manually as well (in case milestone 0 also created/credited)
    await gateway.connect(u1).joinGlobalClub();

    // Set a pending deduction on u1 so we verify deductions follow to newWallet
    await elzoraMain.connect(deployer).setPendingIncomeDeduction(u1.address, ethers.parseUnits("2", 6));

    return {
      deployer,
      root,
      treasury,
      u1,
      u2,
      u3,
      u4,
      u5,
      u6,
      freshWallet,
      freshRootWallet,
      mockUSDT,
      elzoraMain,
      gateway,
    };
  }

  it("migrates full tree, incomes, global matrix, single-leg, weekly, milestones, and deductions cleanly", async function () {
    const { deployer, root, u1, u2, u3, u4, u6, freshWallet, elzoraMain, gateway, mockUSDT } =
      await networkHelpers.loadFixture(deployFixture);

    const memberId = await gateway.getMemberId(u1.address);
    expect(memberId).to.be.gt(0n);

    const profBefore = await gateway.getUser(u1.address);
    const incBefore = await gateway.getIncomeBreakdown(u1.address);
    const gmIdBefore = await gateway.userGlobalMatrixId(u1.address);
    const gcBefore = await gateway.getUserGlobalClubEntries(u1.address);
    const currWeek = await gateway.getCurrentWeeklyEpoch();
    const isWeeklyQualBefore = await gateway.isWeeklyQualifier(currWeek, u1.address);
    expect(isWeeklyQualBefore).to.be.true;
    expect(gcBefore.length).to.be.gt(0);

    // Only owner can migrate
    await expect(
      elzoraMain.connect(u2).changeUserWalletByMemberId(memberId, freshWallet.address)
    ).to.revert(ethers);

    // Execute wallet migration
    await expect(elzoraMain.connect(deployer).changeUserWalletByMemberId(memberId, freshWallet.address))
      .to.emit(elzoraMain, "UserWalletChanged")
      .withArgs(memberId, u1.address, freshWallet.address, (ts: bigint) => ts > 0n);

    // 1. Member ID & oldWallet cleanup
    expect(await gateway.getAddressByMemberId(memberId)).to.equal(freshWallet.address);
    expect(await gateway.getMemberId(freshWallet.address)).to.equal(memberId);
    expect(await gateway.getMemberId(u1.address)).to.equal(0n);
    expect(await elzoraMain.walletMigratedTo(u1.address)).to.equal(freshWallet.address);

    const oldProf = await gateway.getUser(u1.address);
    expect(oldProf.isRegistered).to.be.false;
    expect(await elzoraMain.pendingIncomeDeduction(u1.address)).to.equal(0n);

    // 2. New wallet inherits complete profile, incomes, matrix, single leg, exemption/deduction
    const newProf = await gateway.getUser(freshWallet.address);
    expect(newProf.isRegistered).to.be.true;
    expect(newProf.userAddress).to.equal(freshWallet.address);
    expect(newProf.sponsor).to.equal(profBefore.sponsor);
    expect(newProf.parent).to.equal(profBefore.parent);
    expect(newProf.leftChild).to.equal(profBefore.leftChild);
    expect(newProf.rightChild).to.equal(profBefore.rightChild);
    expect(newProf.directCount).to.equal(profBefore.directCount);
    expect(newProf.totalIncomeEarned).to.equal(profBefore.totalIncomeEarned);

    const newInc = await gateway.getIncomeBreakdown(freshWallet.address);
    expect(newInc.directIncome).to.equal(incBefore.directIncome);
    expect(newInc.clubIncome).to.equal(incBefore.clubIncome);

    expect(await elzoraMain.pendingIncomeDeduction(freshWallet.address)).to.equal(ethers.parseUnits("2", 6));
    expect(await gateway.userGlobalMatrixId(freshWallet.address)).to.equal(gmIdBefore);
    expect(await gateway.globalMatrixUsers(gmIdBefore)).to.equal(freshWallet.address);

    // 3. Parent & children & sponsor pointers updated
    const rootProf = await gateway.getUser(root.address);
    expect(rootProf.leftChild).to.equal(freshWallet.address);
    expect((await gateway.getDirectReferrals(root.address)).includes(freshWallet.address)).to.be.true;
    expect((await gateway.getDirectReferrals(root.address)).includes(u1.address)).to.be.false;

    expect((await gateway.getUser(u2.address)).parent).to.equal(freshWallet.address);
    expect((await gateway.getUser(u3.address)).parent).to.equal(freshWallet.address);
    expect((await gateway.getUser(u4.address)).sponsor).to.equal(freshWallet.address);
    expect((await gateway.getDirectReferrals(freshWallet.address)).length).to.equal(3);

    // 4. Single-leg Global Club entries point to freshWallet
    const gcAfter = await gateway.getUserGlobalClubEntries(freshWallet.address);
    expect(gcAfter.length).to.equal(gcBefore.length);
    const gcEntry = await gateway.getGlobalClubEntry(gcAfter[0]);
    expect(gcEntry.user).to.equal(freshWallet.address);

    // 5. Weekly qualifier updated for future distribution
    expect(await gateway.isWeeklyQualifier(currWeek, freshWallet.address)).to.be.true;
    expect(await gateway.isWeeklyQualifier(currWeek, u1.address)).to.be.false;
    const qualifiers = await gateway.getWeeklyQualifiers(currWeek);
    expect(qualifiers.includes(freshWallet.address)).to.be.true;
    expect(qualifiers.includes(u1.address)).to.be.false;

    // 6. Post-migration activity: registering u6 under freshWallet pays freshWallet ($10 Direct - $2 deduction = $8), NOT u1
    const oldBalBefore = await mockUSDT.balanceOf(u1.address);
    const newBalBefore = await mockUSDT.balanceOf(freshWallet.address);
    await gateway.connect(u6).register(freshWallet.address, freshWallet.address, 2);
    expect(await mockUSDT.balanceOf(u1.address)).to.equal(oldBalBefore);
    // freshWallet gets $10 Direct (minus $2 pending deduction = $8) + possibly affiliate/binary ($4/pair if matched)
    expect(await mockUSDT.balanceOf(freshWallet.address)).to.be.gte(newBalBefore + ethers.parseUnits("8", 6));

    // 7. Weekly distribution pays freshWallet, not u1
    await networkHelpers.time.increase(7 * 86400 + 10);
    await elzoraMain.connect(deployer).createWeeklyPoolSnapshot(currWeek);
    const balPreWeekly = await mockUSDT.balanceOf(freshWallet.address);
    const oldPreWeekly = await mockUSDT.balanceOf(u1.address);
    await elzoraMain.connect(deployer).distributeWeeklyBatch(currWeek, 50);
    expect(await mockUSDT.balanceOf(freshWallet.address)).to.be.gt(balPreWeekly);
    expect(await mockUSDT.balanceOf(u1.address)).to.equal(oldPreWeekly);
  });

  it("validates inputs and updates rootAddress when migrating Root member ID", async function () {
    const { deployer, root, u1, u2, freshRootWallet, elzoraMain, gateway } =
      await networkHelpers.loadFixture(deployFixture);

    // Cannot migrate to address(0), already registered user, or non-existent memberId
    await expect(
      elzoraMain.connect(deployer).changeUserWalletByMemberId(10001, ethers.ZeroAddress)
    ).to.be.revertedWithCustomError(elzoraMain, "ZeroAddress");

    await expect(
      elzoraMain.connect(deployer).changeUserWalletByMemberId(10001, u1.address)
    ).to.be.revertedWithCustomError(elzoraMain, "AlreadyRegistered");

    await expect(
      elzoraMain.connect(deployer).changeUserWalletByMemberId(99999, freshRootWallet.address)
    ).to.be.revertedWithCustomError(elzoraMain, "UserNotRegistered");

    // Migrate Root (ELZ10001) to freshRootWallet -> updates rootAddress and isExemptFromDirects, preserves deployer owner()
    await elzoraMain.connect(deployer).changeUserWalletByMemberId(10001, freshRootWallet.address);
    expect(await elzoraMain.rootAddress()).to.equal(freshRootWallet.address);
    expect(await elzoraMain.owner()).to.equal(deployer.address);
    expect(await gateway.isExemptFromDirects(freshRootWallet.address)).to.be.true;
    expect(await gateway.isExemptFromDirects(root.address)).to.be.false;
    expect(await gateway.globalMatrixUsers(1)).to.equal(freshRootWallet.address);
  });
});
