import { createContext, useContext } from 'react';
import type { Ticker } from './ticker.ts';

/** The running frame ticker, or null before it exists (provided by Main). */
export const TickerContext = createContext<Ticker | null>(null);

export const useTicker = () => useContext(TickerContext);
