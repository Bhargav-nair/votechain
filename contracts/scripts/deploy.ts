import { artifacts, ethers, network } from "hardhat";
import fs from "fs";
import path from "path";

/** Folder the frontend reads its ABI and addresses from. */
const OUTPUT_DIR = path.resolve(__dirname, "..", "..", "frontend", "src", "contracts");
const ABI_FILE = path.join(OUTPUT_DIR, "VoteChain.json");
const ADDRESSES_FILE = path.join(OUTPUT_DIR, "addresses.json");

type AddressEntry = { address: string; deployBlock: number };
type AddressBook = Record<string, AddressEntry>;

function readAddressBook(): AddressBook {
  if (!fs.existsSync(ADDRESSES_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as AddressBook) : {};
  } catch {
    console.warn("addresses.json was unreadable and will be rewritten from scratch.");
    return {};
  }
}

async function main(): Promise<void> {
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log(`Network     : ${network.name} (chainId ${chainId})`);
  console.log(`Deployer    : ${deployer.address}`);
  console.log(`Balance     : ${ethers.formatEther(balance)} ETH`);

  const factory = await ethers.getContractFactory("VoteChain");
  const voteChain = await factory.deploy();

  const deployTx = voteChain.deploymentTransaction();
  if (!deployTx) throw new Error("No deployment transaction was produced.");

  const confirmations = chainId === 31337 ? 1 : 5;
  console.log(`Tx hash     : ${deployTx.hash}`);
  console.log(`Waiting for ${confirmations} confirmation(s)...`);

  const receipt = await deployTx.wait(confirmations);
  if (!receipt) throw new Error("Deployment receipt was null.");

  const address = await voteChain.getAddress();
  const deployBlock = receipt.blockNumber;

  // ---- generated file 1: ABI ----------------------------------------
  const artifact = await artifacts.readArtifact("VoteChain");
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(ABI_FILE, `${JSON.stringify({ abi: artifact.abi }, null, 2)}\n`, "utf8");

  // ---- generated file 2: addresses (merged, other chains kept) -------
  const book = readAddressBook();
  book[String(chainId)] = { address, deployBlock };
  fs.writeFileSync(ADDRESSES_FILE, `${JSON.stringify(book, null, 2)}\n`, "utf8");

  console.log("");
  console.log(`VoteChain deployed at: ${address}`);
  console.log(`Deploy block        : ${deployBlock}`);
  console.log(`ABI written to      : ${ABI_FILE}`);
  console.log(`Addresses written to: ${ADDRESSES_FILE}`);

  if (chainId === 11155111) {
    console.log("");
    console.log(`Verify with: npx hardhat verify --network sepolia ${address}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
