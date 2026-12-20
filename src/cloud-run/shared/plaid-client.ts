import { Plaid, PlaidClient as PlaidSdkClient, PlaidError } from "plaid";
import { PlaidExchangeRejectedError } from "./plaid-errors";
import { HttpStatus } from "./http-status.js";

export type PlaidClientOptions = {
  apiBaseUrl: string;
  clientId: string;
  getApiSecret: () => Promise<string>;
  fetcher: typeof fetch;
};

export type HostedLinkToken = {
  linkToken: string;
  hostedLinkUrl: string;
  expiresAtMs: number;
};

export type ExchangedPlaidItem = { itemId: string; accessToken: string };

export type PlaidAccountSnapshot = {
  itemId: string;
  institutionId: string | null;
  institutionName: string | null;
  accounts: PlaidAccountSnapshotAccount[];
};

export type PlaidAccountSnapshotAccount = {
  accountId: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
};

export type PlaidTransactionSyncPage = {
  added: Array<{
    accountId: string;
    pending: boolean;
    transactionId: string;
    postedDate: string;
    amount: number;
    isoCurrencyCode: string | null;
    unofficialCurrencyCode: string | null;
    name: string;
    merchantName: string | null;
    originalDescription: string | null;
    checkNumber: string | null;
  }>;
  modified: PlaidTransactionSyncPage["added"];
  nextCursor: string;
  hasMore: boolean;
  historyStatus: "loading" | "complete" | "unknown";
  balances: Array<{
    accountId: string;
    currentBalance: number | null;
    availableBalance: number | null;
    isoCurrencyCode: string | null;
    unofficialCurrencyCode: string | null;
  }>;
};

export class PlaidClient {
  private readonly client: PlaidSdkClient;

  constructor(options: PlaidClientOptions) {
    this.client = new PlaidSdkClient({
      baseUrl: options.apiBaseUrl,
      clientId: options.clientId,
      secret: options.getApiSecret,
      fetch: options.fetcher,
    });
  }

  async createHostedLinkToken(webhookUrl: string): Promise<HostedLinkToken> {
    const response = await this.client.link.createToken({
      client_name: "Common Cents",
      user: { client_user_id: "common-cents-installation" },
      country_codes: [Plaid.CountryCode.Us],
      language: "en",
      products: [Plaid.Products.Transactions],
      transactions: { days_requested: 90 },
      webhook: webhookUrl,
      hosted_link: {},
      enable_multi_item_link: false,
    });

    if (typeof response.hosted_link_url !== "string") {
      throw new Error("Plaid returned an invalid Hosted Link URL.");
    }
    const expiresAtMs = Date.parse(response.expiration);
    if (!Number.isFinite(expiresAtMs)) throw new Error("Plaid returned an invalid Link expiry.");

    return {
      linkToken: response.link_token,
      hostedLinkUrl: response.hosted_link_url,
      expiresAtMs,
    };
  }

  async exchangePublicToken(publicToken: string): Promise<ExchangedPlaidItem> {
    try {
      const response = await this.client.item.exchangePublicToken({ public_token: publicToken });
      return { itemId: response.item_id, accessToken: response.access_token };
    } catch (error) {
      if (
        error instanceof PlaidError &&
        error.statusCode !== undefined &&
        error.statusCode >= HttpStatus.BadRequest &&
        error.statusCode < HttpStatus.InternalServerError &&
        error.statusCode !== HttpStatus.RequestTimeout &&
        error.statusCode !== HttpStatus.TooManyRequests
      ) {
        throw new PlaidExchangeRejectedError("Plaid rejected the public token.");
      }
      throw error;
    }
  }

  async getAccountSnapshot(accessToken: string): Promise<PlaidAccountSnapshot> {
    const response = await this.client.accounts.get({ access_token: accessToken });
    return {
      itemId: response.item.item_id,
      institutionId: response.item.institution_id ?? null,
      institutionName: response.item.institution_name ?? null,
      accounts: response.accounts.map((account) => ({
        accountId: account.account_id,
        name: account.name,
        officialName: account.official_name,
        mask: account.mask,
        type: account.type,
        subtype: account.subtype,
      })),
    };
  }

  async getWebhookVerificationKey(keyId: string): Promise<Plaid.JwkPublicKey | null> {
    try {
      const response = await this.client.webhook.getVerificationKey({ key_id: keyId });
      return response.key;
    } catch (error) {
      if (error instanceof Plaid.BadRequestError) return null;
      throw error;
    }
  }

  async syncTransactions(
    accessToken: string,
    cursor: string | null,
  ): Promise<PlaidTransactionSyncPage> {
    const response = await this.client.transactions.sync({
      access_token: accessToken,
      ...(cursor === null ? {} : { cursor }),
      options: { include_original_description: true },
    });
    const status = response.transactions_update_status;
    return {
      added: response.added.map(mapTransaction),
      modified: response.modified.map(mapTransaction),
      nextCursor: response.next_cursor,
      hasMore: response.has_more,
      historyStatus:
        status === Plaid.TransactionsUpdateStatus.HistoricalUpdateComplete
          ? "complete"
          : status === Plaid.TransactionsUpdateStatus.NotReady ||
              status === Plaid.TransactionsUpdateStatus.InitialUpdateComplete
            ? "loading"
            : "unknown",
      balances: response.accounts.map((account) => ({
        accountId: account.account_id,
        currentBalance: account.balances.current,
        availableBalance: account.balances.available,
        isoCurrencyCode: account.balances.iso_currency_code,
        unofficialCurrencyCode: account.balances.unofficial_currency_code,
      })),
    };
  }
}

function mapTransaction(transaction: Plaid.Transaction): PlaidTransactionSyncPage["added"][number] {
  return {
    accountId: transaction.account_id,
    pending: transaction.pending,
    transactionId: transaction.transaction_id,
    postedDate: transaction.date,
    amount: transaction.amount,
    isoCurrencyCode: transaction.iso_currency_code,
    unofficialCurrencyCode: transaction.unofficial_currency_code,
    name: transaction.name,
    merchantName: transaction.merchant_name ?? null,
    originalDescription: transaction.original_description ?? null,
    checkNumber: transaction.payment_meta.check_number ?? null,
  };
}
