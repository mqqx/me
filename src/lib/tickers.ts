/** What the price list shows, in this order, by Yahoo Finance symbol. An index has no currency */
export const TICKERS = [
	{ symbol: 'BTC-USD', label: 'BTC/USD', name: 'Bitcoin', unit: '$', digits: 0 },
	{ symbol: 'EURUSD=X', label: 'EUR/USD', name: 'Euro in US dollars', unit: '$', digits: 4 },
	{ symbol: 'EURTHB=X', label: 'EUR/THB', name: 'Euro in Thai baht', unit: '฿', digits: 2 },
	{ symbol: 'SXRV.DE', label: 'SXRV.DE', name: 'iShares Nasdaq 100 (Acc)', unit: '€', digits: 2 },
	{ symbol: '^NDX', label: 'NDX', name: 'Nasdaq 100', unit: '', digits: 0 }
] as const;

export type Ticker = (typeof TICKERS)[number];
