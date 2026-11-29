export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "USER_BLOCKED"
  | "EVENT_NOT_OPEN"
  | "OWN_EVENT"
  | "ALREADY_APPLIED"
  | "REAPPLY_FORBIDDEN"
  | "NO_FREE_SEATS"
  | "INVALID_STATE"
  | "TOO_LATE_TO_RESCHEDULE"
  | "RESCHEDULE_IN_PAST"
  | "CAPACITY_BELOW_TAKEN"
  | "FIELD_LOCKED"
  | "INVALID_SIGNATURE";

const MESSAGES_UK: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Увійдіть, щоб продовжити",
  FORBIDDEN: "У вас немає доступу до цієї дії",
  NOT_FOUND: "Не знайдено",
  VALIDATION: "Перевірте правильність заповнення полів",
  USER_BLOCKED: "Ваш акаунт заблоковано",
  EVENT_NOT_OPEN: "На цю подію вже не можна записатися",
  OWN_EVENT: "Не можна записатися на власну подію",
  ALREADY_APPLIED: "Ви вже записані на цю подію",
  REAPPLY_FORBIDDEN: "Організатор не прийняв вашу заявку на цю подію",
  NO_FREE_SEATS: "Немає вільних місць",
  INVALID_STATE: "Цю дію зараз виконати не можна",
  TOO_LATE_TO_RESCHEDULE:
    "Перенести можна не пізніше ніж за 24 години до початку",
  RESCHEDULE_IN_PAST: "Нова дата має бути в майбутньому",
  CAPACITY_BELOW_TAKEN: "Місць не може бути менше, ніж уже зайнято",
  FIELD_LOCKED: "Це поле не можна змінити після першої заявки",
  INVALID_SIGNATURE: "Недійсний підпис запиту",
};

export function errorMessageUk(code: ErrorCode): string {
  return MESSAGES_UK[code];
}

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message?: string,
    public readonly details: { messageUk?: string } = {},
  ) {
    super(message ?? code);
    this.name = "DomainError";
  }

  get messageUk(): string {
    return this.details.messageUk ?? errorMessageUk(this.code);
  }
}
