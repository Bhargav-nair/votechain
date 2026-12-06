import { AddressChip } from '@/components/ui/AddressChip';
import {
  APP_NAME,
  CHAIN_NAME,
  CONTRACT_ADDRESS,
  IS_DEPLOYED,
  PROTOTYPE_NOTICE,
} from '@/lib/config';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="font-medium text-slate-900">{APP_NAME}</p>
          <p>{PROTOTYPE_NOTICE}.</p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <span>
            Network: <span className="font-medium text-slate-900">{CHAIN_NAME}</span>
          </span>
          {IS_DEPLOYED && CONTRACT_ADDRESS ? (
            <AddressChip address={CONTRACT_ADDRESS} label="Contract" />
          ) : (
            <span className="text-slate-500">Contract not deployed</span>
          )}
        </div>
      </div>
    </footer>
  );
}
