import { IsString, IsMongoId, IsOptional } from 'class-validator';

/** Razorpay — sent by client after checkout modal succeeds */
export class VerifyRazorpayDto {
  @IsMongoId()
  orderId: string;

  @IsString()
  razorpayOrderId: string;   // rzp_order_xxx

  @IsString()
  razorpayPaymentId: string; // pay_xxx

  @IsString()
  razorpaySignature: string; // HMAC-SHA256
}

/**
 * eSewa — decoded from Base64 response on success redirect.
 * The frontend decodes the `data` query param and forwards it here.
 */
export class VerifyEsewaDto {
  @IsString()
  transactionUuid: string;   // What we originally sent as transaction_uuid

  @IsString()
  transactionCode: string;   // Returned by eSewa on success

  @IsString()
  totalAmount: string;       // As string from eSewa response

  @IsString()
  status: string;            // Should be "COMPLETE"

  @IsString()
  signature: string;         // eSewa HMAC — we re-verify this

  @IsString()
  signedFieldNames: string;  // e.g. "transaction_code,status,total_amount,..."
}

/** Unified verify DTO — frontend sends whichever fields are relevant */
export class VerifyPaymentDto {
  @IsMongoId()
  orderId: string;

  // ── Razorpay fields ───────────────────────────────────────────────────────
  @IsString()
  @IsOptional()
  razorpayOrderId?: string;

  @IsString()
  @IsOptional()
  razorpayPaymentId?: string;

  @IsString()
  @IsOptional()
  razorpaySignature?: string;

  // ── eSewa fields ──────────────────────────────────────────────────────────
  @IsString()
  @IsOptional()
  transactionUuid?: string;

  @IsString()
  @IsOptional()
  transactionCode?: string;

  @IsString()
  @IsOptional()
  totalAmount?: string;

  @IsString()
  @IsOptional()
  esewaStatus?: string;

  @IsString()
  @IsOptional()
  esewaSignature?: string;

  @IsString()
  @IsOptional()
  signedFieldNames?: string;
}
