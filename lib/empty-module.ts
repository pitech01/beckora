// Browser stand-in for Node built-ins that Anchor references only in Node-only code paths
// (NodeWallet.local reads ANCHOR_WALLET from disk). Aliased in next.config.ts.
const empty = {};
export default empty;
