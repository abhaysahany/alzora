const { ethers } = require('ethers');
const rpc = 'https://bsc-dataseed.binance.org/';
const provider = new ethers.JsonRpcProvider(rpc);

const PROXY = '0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C';
const userAddr = '0x05526902Ac21E9C651112dD06229C2C7D2CcfbcD';

async function check() {
  const abi = [
    'function allUsers(uint256) view returns (address)',
    'function totalUsers() view returns (uint256)',
    'function users(address) view returns (uint256 id, address referrer, uint256 directCount, uint256 totalEarned, uint256 totalWithdrawn, uint256 registrationTime, uint256 currentMatrixLevel, uint256 currentPackage, uint256 globalClubEntriesCount, uint256 globalClubCycles, uint256 activeCyclesCount, bool isCapped, uint256 cappedEarnings, bool exists)',
    'function globalClubEntries(uint256) view returns (address user, uint256 entryTime, uint256 cycleTimestamp, bool isReentry, bool isCompleted)',
    'function totalGlobalClubEntries() view returns (uint256)',
    'function globalClubQueueHead() view returns (uint256)',
    'function userGlobalClubEntries(address, uint256) view returns (uint256)'
  ];
  const contract = new ethers.Contract(PROXY, abi, provider);

  const u = await contract.users(userAddr);
  console.log('Target User 0x0552...:');
  console.log('ID:', u.id.toString());
  console.log('RegTime:', new Date(Number(u.registrationTime) * 1000).toISOString());
  console.log('Directs:', u.directCount.toString());
  console.log('GC Entries Count:', u.globalClubEntriesCount.toString());
  console.log('GC Cycles:', u.globalClubCycles.toString());

  const totUsers = await contract.totalUsers();
  console.log('\ntotalUsers in contract:', totUsers.toString());

  console.log('\n--- First 20 users in allUsers ---');
  let targetIndex = -1;
  for (let i = 0; i < Number(totUsers); i++) {
    const addr = await contract.allUsers(i);
    const uData = await contract.users(addr);
    if (addr.toLowerCase() === userAddr.toLowerCase()) {
      targetIndex = i;
    }
    if (i < 15 || addr.toLowerCase() === userAddr.toLowerCase()) {
      console.log(`UserIndex ${i}: ID=${uData.id.toString()} Addr=${addr} Reg=${new Date(Number(uData.registrationTime)*1000).toLocaleTimeString()} GC_Count=${uData.globalClubEntriesCount.toString()} Cycles=${uData.globalClubCycles.toString()}`);
    }
  }
  console.log(`\nTarget user index in allUsers: ${targetIndex}`);

  console.log('\n--- Check all 52 Global Club Entries ---');
  const totalGC = await contract.totalGlobalClubEntries();
  console.log('Total Global Club Entries:', totalGC.toString());

  for (let i = 0; i < Number(totalGC); i++) {
    const entry = await contract.globalClubEntries(i);
    const uData = await contract.users(entry.user);
    const isTarget = entry.user.toLowerCase() === userAddr.toLowerCase();
    const mark = isTarget ? ' >>> TARGET <<<' : '';
    console.log(`GC Entry #${i}: UserID=${uData.id.toString()} Addr=${entry.user.slice(0, 8)}... Time=${new Date(Number(entry.entryTime)*1000).toLocaleTimeString()} isReentry=${entry.isReentry} isCompleted=${entry.isCompleted}${mark}`);
  }
}

check().catch(console.error);
