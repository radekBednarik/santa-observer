/** Injectable time source returning UTC epoch milliseconds (constitution Principle I). */
export interface Clock {
  now(): number;
}
