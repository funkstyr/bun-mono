import { useCallback, useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@bun-mono/core-ui/button";
import { Field, FieldDescription, FieldLabel } from "@bun-mono/core-ui/field";
import { Textarea } from "@bun-mono/core-ui/textarea";

type Props = {
  onSend: (text: string) => void;
  onTyping: () => void;
  disabled: boolean;
};

const MAX = 2000;

export function MessageInput({ onSend, onTyping, disabled }: Props): React.ReactElement {
  const [text, setText] = useState("");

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
    (e: FormEvent): void => {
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
            placeholder={disabled ? "Connecting..." : "Type a message"}
          />

          <FieldDescription className="text-right">
            {text.length}/{MAX}
          </FieldDescription>
        </Field>

        <Button type="submit" disabled={disabled || text.trim().length === 0}>
          Send
        </Button>
      </div>
    </form>
  );
}
