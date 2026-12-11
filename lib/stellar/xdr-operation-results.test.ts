import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { decodeTxError } from "./xdrDecode";
import { transactionResult } from "./xdr-test-fixtures";

// One real serialized result union per protocol operation. Passive sell offers
// intentionally use ManageSellOfferResult: that is the protocol's wire format.
const operationResults = [
  {
    result: xdr.OperationResultTr.createAccount(
      xdr.CreateAccountResult.createAccountMalformed(),
    ),
    expected: "create account malformed",
  },
  {
    result: xdr.OperationResultTr.payment(
      xdr.PaymentResult.paymentUnderfunded(),
    ),
    expected: "payment underfunded",
  },
  {
    result: xdr.OperationResultTr.pathPaymentStrictReceive(
      xdr.PathPaymentStrictReceiveResult.pathPaymentStrictReceiveMalformed(),
    ),
    expected: "path payment strict receive malformed",
  },
  {
    result: xdr.OperationResultTr.manageSellOffer(
      xdr.ManageSellOfferResult.manageSellOfferMalformed(),
    ),
    expected: "manage sell offer malformed",
  },
  {
    result: xdr.OperationResultTr.createPassiveSellOffer(
      xdr.ManageSellOfferResult.manageSellOfferMalformed(),
    ),
    expected: "manage sell offer malformed",
  },
  {
    result: xdr.OperationResultTr.setOptions(
      xdr.SetOptionsResult.setOptionsLowReserve(),
    ),
    expected: "set options low reserve",
  },
  {
    result: xdr.OperationResultTr.changeTrust(
      xdr.ChangeTrustResult.changeTrustMalformed(),
    ),
    expected: "change trust malformed",
  },
  {
    result: xdr.OperationResultTr.allowTrust(
      xdr.AllowTrustResult.allowTrustMalformed(),
    ),
    expected: "allow trust malformed",
  },
  {
    result: xdr.OperationResultTr.accountMerge(
      xdr.AccountMergeResult.accountMergeMalformed(),
    ),
    expected: "account merge malformed",
  },
  {
    result: xdr.OperationResultTr.inflation(
      xdr.InflationResult.inflationNotTime(),
    ),
    expected: "inflation not time",
  },
  {
    result: xdr.OperationResultTr.manageData(
      xdr.ManageDataResult.manageDataInvalidName(),
    ),
    expected: "manage data invalid name",
  },
  {
    result: xdr.OperationResultTr.bumpSequence(
      xdr.BumpSequenceResult.bumpSequenceBadSeq(),
    ),
    expected: "bump sequence bad seq",
  },
  {
    result: xdr.OperationResultTr.manageBuyOffer(
      xdr.ManageBuyOfferResult.manageBuyOfferMalformed(),
    ),
    expected: "manage buy offer malformed",
  },
  {
    result: xdr.OperationResultTr.pathPaymentStrictSend(
      xdr.PathPaymentStrictSendResult.pathPaymentStrictSendMalformed(),
    ),
    expected: "path payment strict send malformed",
  },
  {
    result: xdr.OperationResultTr.createClaimableBalance(
      xdr.CreateClaimableBalanceResult.createClaimableBalanceMalformed(),
    ),
    expected: "create claimable balance malformed",
  },
  {
    result: xdr.OperationResultTr.claimClaimableBalance(
      xdr.ClaimClaimableBalanceResult.claimClaimableBalanceDoesNotExist(),
    ),
    expected: "claim claimable balance does not exist",
  },
  {
    result: xdr.OperationResultTr.beginSponsoringFutureReserves(
      xdr.BeginSponsoringFutureReservesResult.beginSponsoringFutureReservesMalformed(),
    ),
    expected: "begin sponsoring future reserves malformed",
  },
  {
    result: xdr.OperationResultTr.endSponsoringFutureReserves(
      xdr.EndSponsoringFutureReservesResult.endSponsoringFutureReservesNotSponsored(),
    ),
    expected: "end sponsoring future reserves not sponsored",
  },
  {
    result: xdr.OperationResultTr.revokeSponsorship(
      xdr.RevokeSponsorshipResult.revokeSponsorshipMalformed(),
    ),
    expected: "revoke sponsorship malformed",
  },
  {
    result: xdr.OperationResultTr.clawback(
      xdr.ClawbackResult.clawbackMalformed(),
    ),
    expected: "clawback malformed",
  },
  {
    result: xdr.OperationResultTr.clawbackClaimableBalance(
      xdr.ClawbackClaimableBalanceResult.clawbackClaimableBalanceDoesNotExist(),
    ),
    expected: "clawback claimable balance does not exist",
  },
  {
    result: xdr.OperationResultTr.setTrustLineFlags(
      xdr.SetTrustLineFlagsResult.setTrustLineFlagsMalformed(),
    ),
    expected: "set trust line flags malformed",
  },
  {
    result: xdr.OperationResultTr.liquidityPoolDeposit(
      xdr.LiquidityPoolDepositResult.liquidityPoolDepositMalformed(),
    ),
    expected: "liquidity pool deposit malformed",
  },
  {
    result: xdr.OperationResultTr.liquidityPoolWithdraw(
      xdr.LiquidityPoolWithdrawResult.liquidityPoolWithdrawMalformed(),
    ),
    expected: "liquidity pool withdraw malformed",
  },
  {
    result: xdr.OperationResultTr.invokeHostFunction(
      xdr.InvokeHostFunctionResult.invokeHostFunctionMalformed(),
    ),
    expected: "invoke host function malformed",
  },
  {
    result: xdr.OperationResultTr.extendFootprintTtl(
      xdr.ExtendFootprintTtlResult.extendFootprintTtlMalformed(),
    ),
    expected: "extend footprint ttl malformed",
  },
  {
    result: xdr.OperationResultTr.restoreFootprint(
      xdr.RestoreFootprintResult.restoreFootprintMalformed(),
    ),
    expected: "restore footprint malformed",
  },
];

describe("XDR operation result coverage", () => {
  it("includes exactly one result union for every SDK operation", () => {
    // values() is present at runtime but omitted from the SDK enum declarations.
    const types = (
      xdr.OperationType as unknown as { values(): Array<{ value: number }> }
    ).values();
    expect(
      operationResults
        .map(({ result }) => result.switch().value)
        .sort((a, b) => a - b),
    ).toEqual(types.map((type) => type.value).sort((a, b) => a - b));
  });

  it.each(
    operationResults.map((entry) => ({
      ...entry,
      operation: entry.result.switch().name,
    })),
  )("$operation: decodes $expected", ({ result, expected }) => {
    const input = transactionResult(
      xdr.TransactionResultResult.txFailed([
        xdr.OperationResult.opInner(result),
      ]),
    ).toXDR("base64");
    expect(decodeTxError(input)).toEqual({
      transactionCode: "transaction failed",
      operationCodes: [expected],
    });
  });
});
