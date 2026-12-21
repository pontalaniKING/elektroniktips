// Avpublicering är en egen, låst post. Den publicerade filen och dess historik lämnas orörda.
import type { Catalog, WithdrawalKind } from './types.ts';

export const isWithdrawn = (catalog: Catalog, kind: WithdrawalKind, item: string) =>
	[...catalog.withdrawals.values()].some((w) => w.kind === kind && w.item === item);
