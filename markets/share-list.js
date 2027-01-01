import {stuck} from './stuck.js'

// Public display identities for prebuilt community links. This list never
// controls pool selection, swap routing, risk or verification status.
const mint='9RjwNo6hBPkxayWHCqQD1VjaH8igSizEseNZNbddpump'
export const communityCards=[
 stuck,
 {assetKey:'solana:'+mint,chainId:'solana',tokenAddress:mint,symbol:'STUPID',name:'StupidCoin'}
]
export const communityCard=target=>communityCards.find(asset=>asset.assetKey===target.key)
