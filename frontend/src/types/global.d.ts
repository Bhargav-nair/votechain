import type { Eip1193Provider } from 'ethers';

/**
 * MetaMask (or any EIP-1193 wallet) injects itself at window.ethereum.
 * The extra members are the de-facto standard event API that ethers does not type.
 */
declare global {
  interface InjectedProvider extends Eip1193Provider {
    isMetaMask?: boolean;
    on?: (event: string, handler: (...args: unknown[]) => void) => void;
    removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  }

  interface Window {
    ethereum?: InjectedProvider;
  }
}

export {};
