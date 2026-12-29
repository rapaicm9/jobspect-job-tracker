/**
 * @vitest-environment jsdom
 *
 * Per-file rather than configured: Vitest 4 removed `environmentMatchGlobs`, and
 * everything else in this suite exercises server modules under Node.
 *
 * If every assertion here starts failing with `Invalid hook call`, the install
 * has two copies of React and the primitives are holding the one the renderer is
 * not. Compare what `node_modules/react` resolves to against the copy reached
 * from inside `@base-ui/react` - on Windows a symlink written with the wrong
 * directory casing resolves to a second module id for the same file - and
 * reinstall.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CredentialForm } from "@/features/auth/components/credential-form";
import { SessionEndedNotice } from "@/features/auth/components/session-ended-notice";
import { EMPTY_FORM_STATE, type AuthFormState } from "@/features/auth/form-state";
import { listCountries } from "@/lib/time-zones";
import { FieldError } from "@/ui/field";

// The machine running this has a zone of its own.
vi.mock("@/lib/use-device-zone", () => ({ useDeviceZone: () => "Europe/Belgrade" }));

// Explicit because Testing Library only registers its own cleanup when Vitest
// runs with globals, which this project does not. Without it each render stacks
// on the last and a query finds the previous test's markup.
afterEach(cleanup);

const PASSWORD_RULES = [
  "The password must be at least 8 characters long.",
  "The password must contain an uppercase letter.",
  "The password must contain a lowercase letter.",
  "The password must contain a digit.",
];

describe("a field the API refused several times over", () => {
  it("renders every message, not the first", () => {
    render(<FieldError id="password-errors" messages={PASSWORD_RULES} />);

    // The rule this component exists to hold. One sentence, or the first of
    // four, turns a single correction into four round trips.
    expect(screen.getAllByRole("listitem")).toHaveLength(PASSWORD_RULES.length);
  });

  it("carries the id the input points at", () => {
    render(<FieldError id="password-errors" messages={PASSWORD_RULES} />);

    // Without this the messages are read as loose text near the field rather
    // than as part of it.
    expect(screen.getByRole("list").id).toBe("password-errors");
  });
});

describe("a field with nothing wrong", () => {
  it.each([[undefined], [[]]])("renders nothing at all (%s)", (messages) => {
    const { container } = render(<FieldError id="password-errors" messages={messages} />);

    // An empty list would still be an element for `aria-describedby` to point
    // at, and a screen reader would announce a list with no items.
    expect(container.innerHTML).toBe("");
  });
});

describe("the reason a session ended", () => {
  it("says plainly when the account was signed out everywhere", () => {
    render(<SessionEndedNotice reason="revoked" />);

    expect(screen.getByRole("alert").textContent).toContain("signed out of every device");
  });

  it("stays calm about an ordinary expiry", () => {
    render(<SessionEndedNotice reason="expired" />);

    const alert = screen.getByRole("alert");
    // A routine expiry must not read like a security event, or the wording for
    // the one that is stops meaning anything.
    expect(alert.textContent).not.toContain("signed out of every device");
    expect(alert.textContent).toContain("sign in again");
  });
});

const HINT = "At least 8 characters, with an uppercase letter, a lowercase letter and a symbol.";

type Action = (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;

const inert: Action = () => Promise.resolve(EMPTY_FORM_STATE);

/** Signing in: no hint, and the password manager should offer a stored secret. */
function renderSignIn(action: Action = inert) {
  return render(
    <CredentialForm
      action={action}
      submitLabel="Sign in"
      pendingLabel="Signing in…"
      passwordAutoComplete="current-password"
    />,
  );
}

/** Registering: the policy is stated up front, so there is a hint to describe. */
function renderRegister(action: Action = inert) {
  return render(
    <CredentialForm
      action={action}
      submitLabel="Create account"
      pendingLabel="Creating account…"
      passwordAutoComplete="new-password"
      passwordHint={HINT}
      countries={listCountries()}
    />,
  );
}

/** Every id in an `aria-describedby`, or an empty list when there is none. */
function describedBy(field: HTMLElement): string[] {
  const value = field.getAttribute("aria-describedby");
  return value === null ? [] : value.split(" ").filter(Boolean);
}

function submit(name: string) {
  const button = screen.getByRole("button", { name });
  // A click in a browser moves focus, and one fired here does not.
  button.focus();
  fireEvent.click(button);
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/**
 * Waited for, because the form moves focus in an effect. The message it moves to is in
 * the page before that has run, and finding the one says nothing about the other.
 */
function focusReaches(element: HTMLElement): Promise<void> {
  return vi.waitFor(() => {
    expect(document.activeElement).toBe(element);
  });
}

function valueOf(label: string): string {
  return screen.getByLabelText<HTMLInputElement>(label).value;
}

describe("the credential form as first rendered", () => {
  it("associates both labels with their inputs", () => {
    renderSignIn();

    // `getByLabelText` resolves through the label, so it passing *is* the
    // assertion: an unassociated label finds nothing.
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
  });

  it("tells the password manager which secret this is", () => {
    renderSignIn();

    expect(screen.getByLabelText("Email").getAttribute("autocomplete")).toBe("email");
    // The one prop that differs between the two pages. Offering a stored
    // password on a registration form, or a new one on sign-in, is the failure.
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");
  });

  it("uses the registration autocomplete when registering", () => {
    renderRegister();

    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("new-password");
  });

  it("describes the password by its hint alone, and claims nothing is wrong", () => {
    renderRegister();

    const password = screen.getByLabelText("Password");
    const [hintId, ...rest] = describedBy(password);

    // Asserted by what the id resolves to rather than by its name: the shared
    // field wiring generates ids, so naming one would test React's counter.
    expect(rest).toEqual([]);
    expect(document.getElementById(hintId ?? "")?.textContent).toBe(HINT);
    expect(password.getAttribute("aria-invalid")).toBe("false");
  });

  it("describes nothing when there is no hint", () => {
    renderSignIn();

    expect(describedBy(screen.getByLabelText("Password"))).toEqual([]);
  });
});

describe("a password the API refused", () => {
  const refuses: Action = () =>
    Promise.resolve({ fieldErrors: { password: PASSWORD_RULES }, formError: null });

  it("keeps the hint and adds the errors, and both ids resolve", async () => {
    renderRegister(refuses);
    submit("Create account");

    // Awaited because the action is a promise: the state arrives after it
    // settles, however fast that is.
    await screen.findByRole("list");

    const password = screen.getByLabelText("Password");
    const ids = describedBy(password);

    // The assertion that matters. A describedby naming an element that is not
    // there is invisible to everyone except the person relying on it.
    for (const id of ids) {
      expect(document.getElementById(id), `#${id} is not in the document`).not.toBeNull();
    }

    // Both, in that order - the complaint first and the standing rule after it.
    // Dropping the hint on the first refusal leaves the rules unreadable exactly
    // when they are needed; dropping the errors makes the refusal silent to
    // anyone not looking at the red text.
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0] ?? "")?.tagName).toBe("UL");
    expect(document.getElementById(ids[1] ?? "")?.textContent).toBe(HINT);

    expect(password.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getAllByRole("listitem")).toHaveLength(PASSWORD_RULES.length);
  });

  it("leaves the email alone", async () => {
    renderRegister(refuses);
    submit("Create account");
    await screen.findByRole("list");

    // One refused field must not mark the other. `aria-invalid` on an untouched
    // input sends a screen-reader user hunting for a problem that isn't there.
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("false");
  });
});

describe("what was typed into a refused form", () => {
  const refuses: Action = () =>
    Promise.resolve({ fieldErrors: { email: ["Taken."] }, formError: null });

  it("is still there, with the first field to fix in focus", async () => {
    renderRegister(refuses);
    type("Email", "someone@example.com");
    type("Password", "Sup3rSecret!");
    submit("Create account");
    await screen.findByText("Taken.");

    expect(valueOf("Email")).toBe("someone@example.com");
    expect(valueOf("Password")).toBe("Sup3rSecret!");
    await focusReaches(screen.getByLabelText("Email"));
  });
});

describe("the password box", () => {
  it("can be read back, and hidden again", () => {
    renderSignIn();
    const password = screen.getByLabelText("Password");
    expect(password.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.getAttribute("type")).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password.getAttribute("type")).toBe("password");
  });
});

describe("the timezone of a new account", () => {
  /** What the form sent, or null for a field it left out. */
  async function sent(change: () => void = () => undefined): Promise<FormDataEntryValue | null> {
    const action = vi.fn(inert);
    renderRegister(action);
    change();
    submit("Create account");
    await vi.waitFor(() => {
      expect(action).toHaveBeenCalled();
    });

    return action.mock.calls[0]?.[1].get("timeZoneId") ?? null;
  }

  const choose = (label: string, value: string) => () => {
    fireEvent.click(screen.getByRole("button", { name: "Change timezone" }));
    type(label, value);
  };

  it("is this device's, said out loud", async () => {
    expect(await sent()).toBe("Europe/Belgrade");
    expect(screen.getByText("Belgrade").parentElement?.textContent).toBe(
      "Reminders will use Belgrade time.",
    );
  });

  it("is a country's own where it has one", async () => {
    expect(await sent(choose("Country", "IN"))).toBe("Asia/Kolkata");
  });

  it("is blank, and not this device's, while a choice is half made", async () => {
    expect(await sent(choose("Country", "US"))).toBe("");
  });

  it("is not asked for when signing in", () => {
    renderSignIn();

    expect(screen.queryByText(/^Reminders will use/)).toBeNull();
  });

  it("opens on a refusal, with the message on the choice it is about", async () => {
    renderRegister(() =>
      Promise.resolve({ fieldErrors: { timeZoneId: ["No such zone."] }, formError: null }),
    );
    submit("Create account");
    await screen.findByText("No such zone.");

    await focusReaches(screen.getByLabelText("Country"));
    expect(screen.queryByRole("button", { name: /timezone$/ })).toBeNull();
  });
});

describe("credentials that were simply wrong", () => {
  const refuses: Action = () =>
    Promise.resolve({ fieldErrors: {}, formError: "The email or password is incorrect." });

  it("says so above the form and blames neither field", async () => {
    renderSignIn(refuses);
    submit("Sign in");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("email or password is incorrect");

    // The API refuses to say which half was wrong so that nobody can discover
    // which addresses have accounts. Marking a field would give that away on
    // this side instead.
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("false");
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe("false");
    // Nothing to send anybody to, so they stay where they were.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sign in" }));
  });
});

describe("the form in flight", () => {
  it("refuses a second submit, and says what it is doing", async () => {
    let finish: (state: AuthFormState) => void = () => undefined;
    const pending = new Promise<AuthFormState>((resolve) => {
      finish = resolve;
    });

    const action = vi.fn(() => pending);
    renderSignIn(action);
    submit("Sign in");

    // A second submit while the first is in flight is a second registration or
    // a second login attempt against a rate limit, so the form has to refuse.
    const button = await screen.findByRole("button", { name: "Signing in…" });
    submit("Signing in…");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    // Not `disabled`, which drops the focus of whoever just pressed it.
    expect(document.activeElement).toBe(button);

    finish(EMPTY_FORM_STATE);

    const settled = await screen.findByRole("button", { name: "Sign in" });
    expect(settled.getAttribute("aria-disabled")).toBe("false");
    expect(action).toHaveBeenCalledTimes(1);
  });
});
