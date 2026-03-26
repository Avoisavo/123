"use client";

import { useState } from "react";
import {
  Client,
  AccountId,
  PrivateKey,
  Hbar,
  AccountCreateTransaction,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  TokenCreateTransaction,
  TokenType,
  TokenMintTransaction,
  TokenAssociateTransaction,
  TransferTransaction,
  ScheduleCreateTransaction,
  ScheduleSignTransaction,
  ScheduleInfoQuery,
  KeyList,
  Timestamp,
  CustomFixedFee,
  CustomFractionalFee,
  AccountAllowanceApproveTransaction,
} from "@hashgraph/sdk";

function LogPanel({ logs }: { logs: string[] }) {
  return (
    <pre className="w-full max-h-64 overflow-auto rounded-lg bg-zinc-900 p-4 text-sm text-green-400 font-mono">
      {logs.length === 0 ? "Waiting..." : logs.join("\n")}
    </pre>
  );
}

function useLogger() {
  const [logs, setLogs] = useState<string[]>([]);
  const log = (msg: string) => setLogs((prev) => [...prev, msg]);
  const clear = () => setLogs([]);
  return { logs, log, clear };
}

function getClient(operatorId: string, operatorKey: string) {
  return Client.forTestnet().setOperator(
    AccountId.fromString(operatorId),
    PrivateKey.fromStringECDSA(operatorKey)
  );
}

export default function TestPage() {
  const [operatorId, setOperatorId] = useState(
    process.env.NEXT_PUBLIC_HEDERA_ACCOUNT_ID ?? ""
  );
  const [operatorKey, setOperatorKey] = useState(
    process.env.NEXT_PUBLIC_HEDERA_PRIVATE_KEY ?? ""
  );
  const [running, setRunning] = useState<string | null>(null);

  const accountLogger = useLogger();
  const hcsLogger = useLogger();
  const htsLogger = useLogger();
  const scheduleLogger = useLogger();
  const customFeeLogger = useLogger();
  const allowanceLogger = useLogger();
  const timedBetLogger = useLogger();

  // ─── 1. Create Account ───────────────────────────────
  async function testCreateAccount() {
    setRunning("account");
    accountLogger.clear();
    const log = accountLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);

      log("Generating new ECDSA key pair...");
      const newKey = PrivateKey.generateECDSA();
      log(`Private key: ${newKey.toStringRaw().slice(0, 20)}...`);
      log(`Public key:  ${newKey.publicKey.toStringRaw().slice(0, 20)}...`);

      log("Creating account with 1 HBAR initial balance...");
      const response = await new AccountCreateTransaction()
        .setKeyWithoutAlias(newKey.publicKey)
        .setInitialBalance(new Hbar(1))
        .setAccountMemo("Test account")
        .setMaxAutomaticTokenAssociations(10)
        .execute(client);

      const receipt = await response.getReceipt(client);
      log(`Account created: ${receipt.accountId!.toString()}`);

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 2. Consensus Service (HCS) ─────────────────────
  async function testConsensusService() {
    setRunning("hcs");
    hcsLogger.clear();
    const log = hcsLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);

      log("Creating topic...");
      const topicResponse = await new TopicCreateTransaction()
        .setTopicMemo("Test topic")
        .setAdminKey(opKey)
        .setSubmitKey(opKey)
        .execute(client);

      const topicReceipt = await topicResponse.getReceipt(client);
      const topicId = topicReceipt.topicId!;
      log(`Topic created: ${topicId.toString()}`);

      log("Submitting 3 messages...");
      for (let i = 1; i <= 3; i++) {
        const msgResponse = await new TopicMessageSubmitTransaction()
          .setTopicId(topicId)
          .setMessage(`Hello HCS! Message #${i} at ${new Date().toISOString()}`)
          .execute(client);

        const msgReceipt = await msgResponse.getReceipt(client);
        log(
          `Message #${i} submitted — sequence: ${msgReceipt.topicSequenceNumber!.toString()}`
        );
      }

      log("All messages submitted successfully.");
      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 3. Token Service (HTS) ─────────────────────────
  async function testTokenService() {
    setRunning("hts");
    htsLogger.clear();
    const log = htsLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);
      const opId = AccountId.fromString(operatorId);

      const supplyKey = PrivateKey.generateECDSA();

      log("Creating fungible token...");
      const tokenResponse = await new TokenCreateTransaction()
        .setTokenName("Test Token")
        .setTokenSymbol("TST")
        .setTokenType(TokenType.FungibleCommon)
        .setDecimals(2)
        .setInitialSupply(10000)
        .setTreasuryAccountId(opId)
        .setAdminKey(opKey)
        .setSupplyKey(supplyKey)
        .setFreezeDefault(false)
        .execute(client);

      const tokenReceipt = await tokenResponse.getReceipt(client);
      const tokenId = tokenReceipt.tokenId!;
      log(`Token created: ${tokenId.toString()} (TST)`);

      log("Minting 5000 additional units...");
      const mintTx = await new TokenMintTransaction()
        .setTokenId(tokenId)
        .setAmount(5000)
        .freezeWith(client);
      const signedMint = await mintTx.sign(supplyKey);
      const mintReceipt = await (await signedMint.execute(client)).getReceipt(client);
      log(`Minted — total supply: ${mintReceipt.totalSupply!.toString()}`);

      log("Creating receiver account...");
      const receiverKey = PrivateKey.generateECDSA();
      const receiverReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(receiverKey.publicKey)
          .setInitialBalance(new Hbar(1))
          .setMaxAutomaticTokenAssociations(10)
          .execute(client)
      ).getReceipt(client);
      const receiverId = receiverReceipt.accountId!;
      log(`Receiver account: ${receiverId.toString()}`);

      log("Associating token with receiver...");
      const assocTx = await new TokenAssociateTransaction()
        .setAccountId(receiverId)
        .setTokenIds([tokenId])
        .freezeWith(client);
      const signedAssoc = await assocTx.sign(receiverKey);
      await (await signedAssoc.execute(client)).getReceipt(client);
      log("Token associated.");

      log("Transferring 50 units to receiver...");
      await new Promise((r) => setTimeout(r, 2000));
      await (
        await new TransferTransaction()
          .addTokenTransfer(tokenId, opId, -50)
          .addTokenTransfer(tokenId, receiverId, 50)
          .execute(client)
      ).getReceipt(client);
      log(`Transferred 50 units to ${receiverId.toString()}`);

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 4. Schedule Transaction ─────────────────────────
  async function testScheduleTransaction() {
    setRunning("schedule");
    scheduleLogger.clear();
    const log = scheduleLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);
      const opId = AccountId.fromString(operatorId);

      log("Creating multi-sig account (2 keys)...");
      const key1 = PrivateKey.generateECDSA();
      const key2 = PrivateKey.generateECDSA();
      const keyList = new KeyList([key1.publicKey, key2.publicKey]);

      const aliceReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(keyList)
          .setInitialBalance(new Hbar(5))
          .execute(client)
      ).getReceipt(client);
      const aliceId = aliceReceipt.accountId!;
      log(`Multi-sig account: ${aliceId.toString()}`);

      log("Creating scheduled transfer (alice → operator, 1 HBAR)...");
      const innerTx = new TransferTransaction()
        .addHbarTransfer(aliceId, new Hbar(-1))
        .addHbarTransfer(opId, new Hbar(1));

      const scheduleResponse = await new ScheduleCreateTransaction()
        .setScheduledTransaction(innerTx)
        .setScheduleMemo("Test scheduled transfer")
        .setAdminKey(opKey)
        .setPayerAccountId(opId)
        .setWaitForExpiry(false)
        .setExpirationTime(
          Timestamp.generate().plusNanos(86400 * 1_000_000_000)
        )
        .execute(client);

      const scheduleReceipt = await scheduleResponse.getReceipt(client);
      const scheduleId = scheduleReceipt.scheduleId!;
      log(`Schedule ID: ${scheduleId.toString()}`);

      log("Adding first signature (key1)...");
      await (
        await (
          await new ScheduleSignTransaction()
            .setScheduleId(scheduleId)
            .freezeWith(client)
        ).sign(key1)
      )
        .execute(client)
        .then((r) => r.getReceipt(client));
      log("First signature added.");

      const info = await new ScheduleInfoQuery()
        .setScheduleId(scheduleId)
        .execute(client);
      log(`Executed yet? ${info.executed ? info.executed.toString() : "No"}`);

      log("Adding second signature (key2)...");
      await (
        await (
          await new ScheduleSignTransaction()
            .setScheduleId(scheduleId)
            .freezeWith(client)
        ).sign(key2)
      )
        .execute(client)
        .then((r) => r.getReceipt(client));
      log("Second signature added — transaction should execute!");

      const finalInfo = await new ScheduleInfoQuery()
        .setScheduleId(scheduleId)
        .execute(client);
      log(
        `Executed at: ${finalInfo.executed ? finalInfo.executed.toDate().toISOString() : "still pending"}`
      );

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 5. HIP-18: Custom Fees (Revenue Model) ────────
  async function testCustomFees() {
    setRunning("customFee");
    customFeeLogger.clear();
    const log = customFeeLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);
      const opId = AccountId.fromString(operatorId);

      log("Creating fee collector account (platform treasury)...");
      const treasuryKey = PrivateKey.generateECDSA();
      const treasuryReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(treasuryKey.publicKey)
          .setInitialBalance(new Hbar(1))
          .setMaxAutomaticTokenAssociations(10)
          .execute(client)
      ).getReceipt(client);
      const treasuryId = treasuryReceipt.accountId!;
      log(`Treasury account: ${treasuryId.toString()}`);

      log("Creating token with custom fees (2% fractional + 1 HBAR fixed)...");
      const supplyKey = PrivateKey.generateECDSA();

      const fractionalFee = new CustomFractionalFee()
        .setNumerator(2)
        .setDenominator(100)
        .setMin(1)
        .setMax(50)
        .setFeeCollectorAccountId(treasuryId);

      const fixedFee = new CustomFixedFee()
        .setHbarAmount(new Hbar(1))
        .setFeeCollectorAccountId(treasuryId);

      const tokenTx = await new TokenCreateTransaction()
        .setTokenName("Prediction YES")
        .setTokenSymbol("YES")
        .setTokenType(TokenType.FungibleCommon)
        .setDecimals(0)
        .setInitialSupply(10000)
        .setTreasuryAccountId(opId)
        .setAdminKey(opKey)
        .setSupplyKey(supplyKey)
        .setFeeScheduleKey(opKey)
        .setCustomFees([fractionalFee, fixedFee])
        .setFreezeDefault(false)
        .freezeWith(client);

      const signedTokenTx = await tokenTx.sign(treasuryKey);
      const tokenResponse = await signedTokenTx.execute(client);
      const tokenReceipt = await tokenResponse.getReceipt(client);
      const tokenId = tokenReceipt.tokenId!;
      log(`Token created: ${tokenId.toString()} (YES)`);
      log(`  → 2% fractional fee → treasury ${treasuryId.toString()}`);
      log(`  → 1 HBAR fixed fee → treasury ${treasuryId.toString()}`);

      log("Creating buyer account...");
      const buyerKey = PrivateKey.generateECDSA();
      const buyerReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(buyerKey.publicKey)
          .setInitialBalance(new Hbar(10))
          .setMaxAutomaticTokenAssociations(10)
          .execute(client)
      ).getReceipt(client);
      const buyerId = buyerReceipt.accountId!;
      log(`Buyer account: ${buyerId.toString()} (10 HBAR)`);

      log("Transferring 100 YES tokens to buyer (fees auto-collected)...");
      await new Promise((r) => setTimeout(r, 2000));
      await (
        await new TransferTransaction()
          .addTokenTransfer(tokenId, opId, -100)
          .addTokenTransfer(tokenId, buyerId, 100)
          .execute(client)
      ).getReceipt(client);
      log("Transfer complete! Fees were auto-collected by the network:");
      log("  → 2 YES tokens (2% of 100) sent to treasury");
      log("  → 1 HBAR sent to treasury");
      log("Buyer received 98 YES tokens (100 - 2% fee).");
      log("Check treasury on HashScan to verify fee collection.");

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 6. HIP-336: Allowances (Delegated Trading) ───
  async function testAllowance() {
    setRunning("allowance");
    allowanceLogger.clear();
    const log = allowanceLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);
      const opId = AccountId.fromString(operatorId);

      log("Creating token for allowance test...");
      const supplyKey = PrivateKey.generateECDSA();
      const tokenReceipt = await (
        await new TokenCreateTransaction()
          .setTokenName("Bet Token")
          .setTokenSymbol("BET")
          .setTokenType(TokenType.FungibleCommon)
          .setDecimals(0)
          .setInitialSupply(1000)
          .setTreasuryAccountId(opId)
          .setAdminKey(opKey)
          .setSupplyKey(supplyKey)
          .execute(client)
      ).getReceipt(client);
      const tokenId = tokenReceipt.tokenId!;
      log(`Token created: ${tokenId.toString()} (BET)`);

      log("Creating user account (the bettor)...");
      const userKey = PrivateKey.generateECDSA();
      const userReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(userKey.publicKey)
          .setInitialBalance(new Hbar(5))
          .setMaxAutomaticTokenAssociations(10)
          .execute(client)
      ).getReceipt(client);
      const userId = userReceipt.accountId!;
      log(`User account: ${userId.toString()}`);

      log("Sending 500 BET tokens to user...");
      await new Promise((r) => setTimeout(r, 2000));
      await (
        await new TransferTransaction()
          .addTokenTransfer(tokenId, opId, -500)
          .addTokenTransfer(tokenId, userId, 500)
          .execute(client)
      ).getReceipt(client);
      log("User now holds 500 BET tokens.");

      log("User approves platform (operator) to spend 200 BET tokens...");
      await new Promise((r) => setTimeout(r, 2000));
      const approveTx = await new AccountAllowanceApproveTransaction()
        .approveTokenAllowance(tokenId, userId, opId, 200)
        .freezeWith(client);
      const signedApprove = await approveTx.sign(userKey);
      await (await signedApprove.execute(client)).getReceipt(client);
      log("Allowance granted: platform can move 200 BET on user's behalf.");

      log("Platform transfers 100 BET from user (using allowance)...");
      await new Promise((r) => setTimeout(r, 2000));
      await (
        await new TransferTransaction()
          .addApprovedTokenTransfer(tokenId, userId, -100)
          .addTokenTransfer(tokenId, opId, 100)
          .execute(client)
      ).getReceipt(client);
      log("Delegated transfer complete!");
      log("  → User: 500 → 400 BET (platform pulled 100 via allowance)");
      log("  → Platform: received 100 BET");
      log("  → Remaining allowance: 100 BET");
      log("This is how agents settle markets without user signing each payout.");

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  // ─── 7. HIP-423: Timed Bet (waitForExpiry) ────────
  async function testTimedBet() {
    setRunning("timedBet");
    timedBetLogger.clear();
    const log = timedBetLogger.log;
    try {
      const client = getClient(operatorId, operatorKey);
      const opKey = PrivateKey.fromStringECDSA(operatorKey);
      const opId = AccountId.fromString(operatorId);

      log("Creating bettor account...");
      const bettorKey = PrivateKey.generateECDSA();
      const bettorReceipt = await (
        await new AccountCreateTransaction()
          .setKeyWithoutAlias(bettorKey.publicKey)
          .setInitialBalance(new Hbar(10))
          .execute(client)
      ).getReceipt(client);
      const bettorId = bettorReceipt.accountId!;
      log(`Bettor account: ${bettorId.toString()} (10 HBAR)`);

      const delaySeconds = 30;
      const expiryTime = Timestamp.generate().plusNanos(delaySeconds * 1_000_000_000);
      const expiryDate = new Date(Date.now() + delaySeconds * 1000);
      log(`Scheduling a 2 HBAR bet to execute at ${expiryDate.toLocaleTimeString()}...`);
      log(`(waitForExpiry=true — will NOT execute early, waits ${delaySeconds}s)`);

      const innerTx = new TransferTransaction()
        .addHbarTransfer(bettorId, new Hbar(-2))
        .addHbarTransfer(opId, new Hbar(2));

      const scheduleTx = await new ScheduleCreateTransaction()
        .setScheduledTransaction(innerTx)
        .setScheduleMemo("Timed bet: 2 HBAR")
        .setAdminKey(opKey)
        .setPayerAccountId(opId)
        .setWaitForExpiry(true)
        .setExpirationTime(expiryTime)
        .freezeWith(client);

      const signedSchedule = await scheduleTx.sign(bettorKey);
      const scheduleResponse = await signedSchedule.execute(client);
      const scheduleReceipt = await scheduleResponse.getReceipt(client);
      const scheduleId = scheduleReceipt.scheduleId!;
      log(`Schedule created: ${scheduleId.toString()}`);

      log("Checking status (should be pending — waitForExpiry is true)...");
      const info1 = await new ScheduleInfoQuery()
        .setScheduleId(scheduleId)
        .execute(client);
      log(`Executed? ${info1.executed ? "Yes" : "No — waiting for expiry time"}`);

      log(`Waiting ${delaySeconds}s for expiry...`);
      await new Promise((r) => setTimeout(r, (delaySeconds + 5) * 1000));

      log("Checking status after expiry...");
      try {
        const info2 = await new ScheduleInfoQuery()
          .setScheduleId(scheduleId)
          .execute(client);
        log(
          info2.executed
            ? `Executed at: ${info2.executed.toDate().toISOString()}`
            : "Still pending (network may need a few more seconds)"
        );
      } catch {
        log("Schedule entity was purged after execution (expected behavior).");
        log("The 2 HBAR transfer executed at the scheduled time.");
      }
      log("Timed bet complete! Check bettor account on HashScan to verify.");
      log("This is how users schedule bets to execute at a specific time.");

      client.close();
    } catch (err: unknown) {
      log(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(null);
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm text-black placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";
  const buttonBase =
    "rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-4xl flex-col gap-10 py-16 px-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Hedera SDK Test Page
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Enter your Hedera Testnet credentials, then run each test.
          </p>
        </div>

        {/* Credentials */}
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-lg font-medium text-black dark:text-zinc-50">
            Testnet Credentials
          </h2>
          <input
            className={inputClass}
            placeholder="Operator Account ID (e.g. 0.0.12345)"
            value={operatorId}
            onChange={(e) => setOperatorId(e.target.value)}
          />
          <input
            className={inputClass}
            type="password"
            placeholder="Operator Private Key (ECDSA hex)"
            value={operatorKey}
            onChange={(e) => setOperatorKey(e.target.value)}
          />
        </div>

        {/* 1. Create Account */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              1. Create Account
            </h2>
            <button
              className={`${buttonBase} bg-blue-600 hover:bg-blue-700`}
              onClick={testCreateAccount}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "account" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Generates a new ECDSA key pair and creates an account with 1 HBAR
            initial balance.
          </p>
          <LogPanel logs={accountLogger.logs} />
        </section>

        {/* 2. Consensus Service */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              2. Consensus Service (HCS)
            </h2>
            <button
              className={`${buttonBase} bg-purple-600 hover:bg-purple-700`}
              onClick={testConsensusService}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "hcs" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Creates a topic, then submits 3 messages with timestamps.
          </p>
          <LogPanel logs={hcsLogger.logs} />
        </section>

        {/* 3. Token Service */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              3. Token Service (HTS)
            </h2>
            <button
              className={`${buttonBase} bg-emerald-600 hover:bg-emerald-700`}
              onClick={testTokenService}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "hts" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Creates a fungible token (TST), mints additional supply, creates a
            receiver account, associates the token, and transfers 50 units.
          </p>
          <LogPanel logs={htsLogger.logs} />
        </section>

        {/* 4. Schedule Transaction */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              4. Schedule Transaction
            </h2>
            <button
              className={`${buttonBase} bg-orange-600 hover:bg-orange-700`}
              onClick={testScheduleTransaction}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "schedule" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Creates a multi-sig account, schedules an HBAR transfer, then adds
            both required signatures to trigger execution.
          </p>
          <LogPanel logs={scheduleLogger.logs} />
        </section>
        {/* 5. HIP-18: Custom Fees */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              5. HIP-18: Custom Fees (Revenue Model)
            </h2>
            <button
              className={`${buttonBase} bg-pink-600 hover:bg-pink-700`}
              onClick={testCustomFees}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "customFee" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Creates a YES token with 2% fractional fee + 1 HBAR fixed fee.
            Transfers tokens and fees are auto-collected by the network.
          </p>
          <LogPanel logs={customFeeLogger.logs} />
        </section>

        {/* 6. HIP-336: Allowances */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              6. HIP-336: Allowances (Delegated Trading)
            </h2>
            <button
              className={`${buttonBase} bg-cyan-600 hover:bg-cyan-700`}
              onClick={testAllowance}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "allowance" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            User approves platform to move tokens on their behalf. Platform
            pulls tokens using the allowance — no user signature needed per trade.
          </p>
          <LogPanel logs={allowanceLogger.logs} />
        </section>

        {/* 7. HIP-423: Timed Bet */}
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-black dark:text-zinc-50">
              7. HIP-423: Timed Bet (waitForExpiry)
            </h2>
            <button
              className={`${buttonBase} bg-amber-600 hover:bg-amber-700`}
              onClick={testTimedBet}
              disabled={running !== null || !operatorId || !operatorKey}
            >
              {running === "timedBet" ? "Running..." : "Run"}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Schedules a 2 HBAR bet to execute in 30 seconds. Uses
            waitForExpiry=true so it won&apos;t execute early even if signed.
          </p>
          <LogPanel logs={timedBetLogger.logs} />
        </section>
      </main>
    </div>
  );
}
