---
name: Hedera Knowledge Base
description: Comprehensive knowledge about Hedera Hashgraph DLT — architecture, services, HBAR, developer tools, governance, use cases, and recent developments
type: project
---

# Hedera Hashgraph

## Overview
Hedera is a public distributed ledger built on a DAG (directed acyclic graph) called a **hashgraph**, co-founded by Dr. Leemon Baird and Mance Harmon. Mainnet launched 2019.

## Consensus
- **Gossip-about-gossip** + **virtual voting** = asynchronous Byzantine Fault Tolerance (aBFT)
- Finality: 3-5 seconds, 100% certainty
- No forking possible; fair transaction ordering prevents front-running

## Core Services
- **HCS (Hedera Consensus Service)**: Decentralized notary — timestamps and orders messages without storing data on-chain
- **HTS (Hedera Token Service)**: Native fungible/NFT creation without smart contracts; built-in compliance (freeze, pause, wipe, KYC flags)
- **Smart Contract Service**: EVM-compatible Solidity contracts; interop with HTS/HCS

## HBAR Token
- Fixed supply: 50 billion (no inflation)
- Fees: ~$0.0001/tx, USD-pegged for predictability
- Staking: PoS with no lock-up period
- Used for all network service payments

## Performance
- 10,000+ TPS | 3-5s finality | ~$0.0001/tx | 0.00017 kWh/tx | Carbon negative

## Governing Council
Up to 39 term-limited orgs with equal voting. Members include: Google, IBM, Boeing, Deutsche Telekom, LG, Nomura, DBS Bank, Standard Bank, Tata Communications, Wipro, Chainlink Labs, ServiceNow, Ubisoft, FedEx (joined Feb 2026), and others. 3-year terms, max 2 consecutive.

## Developer Tools
- **SDKs**: Java, JavaScript, Go (official); transitioning to **Hiero** namespace under Linux Foundation
- **AI Agent Kit**: Python SDK for LangChain/Vercel/MCP frameworks
- **EVM tooling**: Hardhat, Foundry via Hedera JSON-RPC Relay
- **Mirror nodes**: REST/gRPC APIs for historical data
- **Developer Playground**: Browser-based Java/JS/Rust against testnet

## Key Use Cases
- **Tokenization/RWAs**: UK's first FX trades with tokenized RWA collateral (Lloyds/Archax); Wyoming's FRNT stable token
- **Supply chain**: FedEx partnership; Fresh Supply Co ($3B agriculture)
- **Sustainability**: Guardian platform for ESG/environmental credentials
- **DeFi**: EVM-compatible with predictable fees, no front-running

## Recent Developments (2025-2026)
- **Hiero / Linux Foundation**: First public L1 to donate entire codebase to Linux Foundation Decentralized Trust
- **HashSphere**: Private permissioned network (beta) for regulated industries
- **Dynamic Address Book**: Mainnet v0.68 (Jan 2026) — seamless network evolution without hard forks
- **HederaCon 2026**: May 4, 2026, Miami Beach (Faena Forum)

**Why:** User asked to learn everything about Hedera — likely relevant to future development work in this project.
**How to apply:** Reference this knowledge when building Hedera-related features, integrating with Hedera SDKs, or discussing blockchain/DLT architecture decisions.
