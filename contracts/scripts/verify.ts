import { ethers, network, run } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * Verifies the deployed VoteChain on Etherscan.
 * Address source: CONTRACT_ADDRESS env var, else the chain entry in addresses.json.
 */
const ADDRESSES_FILE = path.resolve(__dirname, "..", "..", "frontend", "src", "contracts", "addresses.json");

async function main(): Promise<void> {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId === 31337) {
    throw new Error("Etherscan verification is not available on the local Hardhat network.");
  }

  let address = process.env.CONTRACT_ADDRESS ?? "";

  if (!address) {
    if (!fs.existsSync(ADDRESSES_FILE)) {
      throw new Error(`${ADDRESSES_FILE} not found. Deploy first or set CONTRACT_ADDRESS.`);
    }
    const book = JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8")) as Record<string, { address: string }>;
    address = book[String(chainId)]?.address ?? "";
  }

  if (!ethers.isAddress(address)) {
    throw new Error(`No valid contract address for chainId ${chainId}. Set CONTRACT_ADDRESS and retry.`);
  }

  console.log(`Verifying VoteChain at ${address} on ${network.name}...`);

  try {
    await run("verify:verify", { address, constructorArguments: [] });
    console.log("Verification submitted successfully.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.toLowerCase().includes("already verified")) {
      console.log("Contract is already verified.");
      return;
    }
    throw error;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
