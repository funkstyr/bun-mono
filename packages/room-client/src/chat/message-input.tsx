import { useCallback, useState } from "react";
import type { SubmitEvent } from "react";

import { Button } from "@projects/core-ui/button";
import { Field, FieldDescription, FieldLabel } from "@projects/core-ui/field";
import { Textarea } from "@projects/core-ui/textarea";

type Props = {
  onSend: (text: string) => void;
  onTyping: () => void;
  disabled: boolean;
  // Why the User can't send at all for now; disables the input and says so.
  blockedReason?: string | undefined;
};

const MAX = 2000;

export function MessageInput({
  onSend,
  onTyping,
  disabled: offline,
  blockedReason,
}: Props): React.ReactElement {
  const [text, setText] = useState("");
  const disabled = offline || blockedReason !== undefined;

  const handleValueChange = useCallback(
    (value: string): void => {
      setText(value);

      if (value.length > 0) {
        onTyping();
      }
    },
    [onTyping],
  );

  const handleSubmit = useCallback(
    (e: SubmitEvent<HTMLFormElement>): void => {
      e.preventDefault();
      const trimmed = text.trim();

      if (trimmed.length === 0 || trimmed.length > MAX) {
        return;
      }

      onSend(trimmed);
      setText("");
    },
    [onSend, text],
  );

  return (
    <form onSubmit={handleSubmit} className="bg-background border-t px-4 py-2">
      <div className="flex items-start gap-2">
        <Field name="message" disabled={disabled} className="flex-1 gap-1">
          <FieldLabel className="sr-only">Message</FieldLabel>

          <Textarea
            autoResize
            value={text}
            onValueChange={handleValueChange}
            rows={2}
            maxLength={MAX}
            placeholder={blockedReason ?? (offline ? "Connecting..." : "Type a message")}
          />

          {blockedReason === undefined ? (
            <FieldDescription className="text-right">
              {text.length}/{MAX}
            </FieldDescription>
          ) : (
            <FieldDescription>{blockedReason}</FieldDescription>
          )}
        </Field>

        <Button type="submit" disabled={disabled || text.trim().length === 0}>
          Send
        </Button>
      </div>
    </form>
  );
}
