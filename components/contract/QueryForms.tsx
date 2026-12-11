"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScValView } from "@/components/stellar/ScValView";
import { RawPanel } from "@/components/stellar/RawPanel";
import { FunctionSignature } from "./FunctionSignature";
import {
  emptyUnion,
  emptyValue,
  fieldPath,
  itemPath,
  typeLabel,
  type QueryFunction,
  type QueryNamedType,
  type QueryOutcome,
  type QuerySpec,
  type QueryType,
  type QueryValue,
} from "@/lib/stellar/contractQuery";
import { cn } from "@/lib/utils";

interface FormState {
  args: Record<string, QueryValue>;
  pending: boolean;
  outcome: QueryOutcome | null;
}

type Types = Record<string, QueryNamedType>;

const freshForm = (fn: QueryFunction, types: Types): FormState => ({
  args: Object.fromEntries(fn.inputs.map((input) => [input.name, emptyValue(input.type, types)])),
  pending: false,
  outcome: null,
});

// the contract's functions, each opening into a form that asks it for an answer
export function QueryForms({ contractId, spec }: { contractId: string; spec: QuerySpec }) {
  // kept up here so a form keeps its inputs and answer while it is closed
  const [forms, setForms] = useState<Record<string, FormState>>({});

  const update = (name: string, change: (form: FormState) => FormState) =>
    setForms((all) => {
      const fn = spec.functions.find((f) => f.name === name);
      if (!fn) return all;
      return { ...all, [name]: change(all[name] ?? freshForm(fn, spec.types)) };
    });

  async function run(fn: QueryFunction, args: Record<string, QueryValue>) {
    update(fn.name, (form) => ({ ...form, pending: true, outcome: null }));
    let outcome: QueryOutcome;
    try {
      const res = await fetch(`/api/contract/${contractId}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fn: fn.name, args }),
      });
      outcome =
        res.status === 429
          ? { status: "unavailable", message: "Too many requests at once. Try again in a minute." }
          : ((await res.json()) as QueryOutcome);
    } catch {
      outcome = { status: "unavailable", message: "Couldn't reach the server. Check your connection and try again." };
    }
    update(fn.name, (form) => ({ ...form, pending: false, outcome }));
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-dim">
        Open a function to ask the contract for its answer. A query is only simulated: nothing is
        signed, sent to the network or written to the ledger.
      </p>
      <Accordion type="single" collapsible>
        {spec.functions.map((fn) => {
          const form = forms[fn.name] ?? freshForm(fn, spec.types);
          return (
            <AccordionItem key={fn.name} value={fn.name}>
              <AccordionTrigger className="cursor-pointer gap-3 py-2.5 font-normal hover:no-underline">
                <FunctionSignature fn={fn} />
              </AccordionTrigger>
              {/* the answer arrives after opening, so the panel can't keep the height it opened with */}
              <AccordionContent className="h-auto">
                <QueryForm
                  fn={fn}
                  types={spec.types}
                  form={form}
                  onChange={(name, value) =>
                    update(fn.name, (f) => ({
                      ...f,
                      args: { ...f.args, [name]: value },
                      // the complaint was about the old value
                      outcome: f.outcome?.status === "input" ? null : f.outcome,
                    }))
                  }
                  onRun={() => run(fn, form.args)}
                />
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}

function QueryForm({
  fn,
  types,
  form,
  onChange,
  onRun,
}: {
  fn: QueryFunction;
  types: Types;
  form: FormState;
  onChange: (input: string, value: QueryValue) => void;
  onRun: () => void;
}) {
  const { outcome } = form;
  const error = outcome?.status === "input" ? outcome : null;
  return (
    <form
      noValidate
      className="flex flex-col gap-4 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.pending) onRun();
      }}
    >
      {fn.doc && <p className="max-w-prose text-sm whitespace-pre-line text-dim">{fn.doc}</p>}
      {fn.inputs.map((input) => {
        const id = `${fn.name}:${input.name}`;
        return (
          <div key={input.name} className="flex flex-col gap-1.5">
            <label htmlFor={id} className="font-mono text-sm">
              {input.name} <span className="text-xs text-dim">{input.label}</span>
            </label>
            <Field
              id={id}
              name={input.name}
              type={input.type}
              value={form.args[input.name] ?? null}
              onChange={(value) => onChange(input.name, value)}
              path={input.name}
              types={types}
              error={error}
            />
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={form.pending} className="cursor-pointer">
          {form.pending && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {form.pending ? "Asking the contract" : "Run query"}
        </Button>
        {error && (
          <p className="text-sm text-fail">
            {error.path ? "One input needs a fix, see above." : error.message}
          </p>
        )}
      </div>
      <div aria-live="polite">{outcome && outcome.status !== "input" && <Outcome outcome={outcome} />}</div>
    </form>
  );
}

function Outcome({ outcome }: { outcome: Exclude<QueryOutcome, { status: "input" }> }) {
  if (outcome.status === "unavailable") {
    return <p className="text-sm text-dim">{outcome.message}</p>;
  }
  if (outcome.status === "rejected") {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-fail/40 p-3">
        <p className="text-xs uppercase tracking-wider text-fail">No answer</p>
        <p className="text-sm">{outcome.message}</p>
        <RawPanel label="Raw error" entries={[{ label: "Simulation error", value: outcome.raw }]} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <p className="text-xs uppercase tracking-wider text-dim">Answer</p>
      <div className="min-w-0">
        <ScValView value={outcome.value} />
      </div>
      <p className="text-xs text-dim">
        Simulated at ledger {outcome.ledger.toLocaleString("en-US")}. Nothing was sent.
        {outcome.changesState &&
          " Sent as a real transaction, this call would also change the contract's data."}
      </p>
      <RawPanel entries={[{ label: "Result XDR", value: outcome.resultXdr }]} />
    </div>
  );
}

const selectClass =
  "h-9 w-full min-w-0 cursor-pointer rounded-md border border-input bg-transparent px-2 text-base shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm dark:bg-input/30";

const nested = "flex flex-col gap-3 border-l border-border pl-3";

function placeholder(type: QueryType): string {
  switch (type.kind) {
    case "int":
      return type.as === "timepoint"
        ? "seconds since 1970"
        : type.as === "duration"
          ? "seconds"
          : `${type.signed ? "i" : "u"}${type.bits}, whole number`;
    case "address":
      return type.muxed ? "G…, C… or M…" : "G… or C…";
    case "bytes":
      return type.length === null ? "hex" : `${type.length * 2} hex characters`;
    default:
      return "";
  }
}

interface FieldProps {
  /** Goes on the control itself, or on the group for a type made of several. */
  id: string;
  /** What a screen reader calls it. */
  name: string;
  type: QueryType;
  value: QueryValue;
  onChange: (value: QueryValue) => void;
  /** Where this value sits in the function's inputs, the way errors name it. */
  path: string;
  types: Types;
  error: { path: string; message: string } | null;
  depth?: number;
}

function Field(props: FieldProps) {
  const { id, path, error } = props;
  const mine = error?.path === path ? error.message : null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Control {...props} invalid={mine !== null} />
      {mine && (
        <p id={`${id}:error`} role="alert" className="text-xs text-fail">
          {mine}
        </p>
      )}
    </div>
  );
}

// a labelled field one level down
function Sub({ label, hint, ...props }: FieldProps & { label: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="font-mono text-xs">
        {label} {hint && <span className="text-dim">{hint}</span>}
      </label>
      <Field {...props} />
    </div>
  );
}

function Control({
  id,
  name,
  type,
  value,
  onChange,
  path,
  types,
  error,
  depth = 0,
  invalid,
}: FieldProps & { invalid: boolean }) {
  const described = invalid ? `${id}:error` : undefined;
  const child = { types, error, depth: depth + 1 };
  const items = Array.isArray(value) ? value : [];
  const setItem = (index: number, item: QueryValue) => onChange(items.map((v, i) => (i === index ? item : v)));
  const removeItem = (index: number) => onChange(items.filter((_, i) => i !== index));

  switch (type.kind) {
    case "bool":
      return (
        <select
          id={id}
          aria-label={name}
          className={selectClass}
          value={value === true ? "true" : "false"}
          onChange={(e) => onChange(e.target.value === "true")}
        >
          <option value="false">false</option>
          <option value="true">true</option>
        </select>
      );
    case "int":
    case "string":
    case "symbol":
    case "address":
    case "bytes":
      return (
        <Input
          id={id}
          aria-label={name}
          aria-invalid={invalid || undefined}
          aria-describedby={described}
          className={cn(type.kind !== "string" && "font-mono")}
          inputMode={type.kind === "int" ? "numeric" : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={placeholder(type)}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "option":
      return (
        <div className="flex flex-col gap-2">
          <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-sm text-dim">
            <input
              type="checkbox"
              className="size-4 cursor-pointer accent-primary"
              checked={value !== null}
              onChange={(e) => onChange(e.target.checked ? emptyValue(type.of, types, depth) : null)}
            />
            Set a value
          </label>
          {value !== null && (
            <Control
              id={id}
              name={name}
              type={type.of}
              value={value}
              onChange={onChange}
              path={path}
              invalid={invalid}
              {...child}
            />
          )}
        </div>
      );
    case "vec":
      return (
        <div id={id} role="group" aria-label={name} className={nested}>
          {items.map((item, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="pt-2 font-mono text-xs text-dim select-none">{i}</span>
              <div className="min-w-0 flex-1">
                <Field
                  id={`${id}[${i}]`}
                  name={`${name} item ${i}`}
                  type={type.of}
                  value={item}
                  onChange={(v) => setItem(i, v)}
                  path={itemPath(path, i)}
                  {...child}
                />
              </div>
              <RemoveButton label={`Remove item ${i} of ${name}`} onClick={() => removeItem(i)} />
            </div>
          ))}
          <AddButton
            label="Add an item"
            onClick={() => onChange([...items, emptyValue(type.of, types, depth)])}
          />
        </div>
      );
    case "map":
      return (
        <div id={id} role="group" aria-label={name} className={nested}>
          {items.map((entry, i) => {
            const [key, val] = Array.isArray(entry) ? entry : [null, null];
            return (
              <div key={i} className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <Sub
                    label="key"
                    hint={typeLabel(type.key)}
                    id={`${id}[${i}].key`}
                    name={`${name} key ${i}`}
                    type={type.key}
                    value={key ?? null}
                    onChange={(v) => setItem(i, [v, val ?? null])}
                    path={fieldPath(itemPath(path, i), "key")}
                    {...child}
                  />
                  <Sub
                    label="value"
                    hint={typeLabel(type.value)}
                    id={`${id}[${i}].value`}
                    name={`${name} value ${i}`}
                    type={type.value}
                    value={val ?? null}
                    onChange={(v) => setItem(i, [key ?? null, v])}
                    path={fieldPath(itemPath(path, i), "value")}
                    {...child}
                  />
                </div>
                <RemoveButton label={`Remove entry ${i} of ${name}`} onClick={() => removeItem(i)} />
              </div>
            );
          })}
          <AddButton
            label="Add an entry"
            onClick={() =>
              onChange([...items, [emptyValue(type.key, types, depth), emptyValue(type.value, types, depth)]])
            }
          />
        </div>
      );
    case "tuple":
      return (
        <Positions id={id} name={name} of={type.of} items={items} setItem={setItem} path={path} {...child} />
      );
    case "named": {
      const named = types[type.name];
      if (!named) return <p className="text-sm text-dim">The contract doesn&apos;t describe this type.</p>;
      return (
        <NamedControl
          id={id}
          name={name}
          named={named}
          value={value}
          onChange={onChange}
          path={path}
          invalid={invalid}
          {...child}
        />
      );
    }
    case "void":
      return <p className="text-sm text-dim">No value to give.</p>;
    case "unsupported":
      return <p className="text-sm text-dim">A {type.name} input can&apos;t be filled in a form yet.</p>;
  }
}

// values that go by position: a tuple, a tuple struct, a union case's values
function Positions({
  id,
  name,
  of,
  items,
  setItem,
  path,
  types,
  error,
  depth,
}: {
  id: string;
  name: string;
  of: QueryType[];
  items: QueryValue[];
  setItem: (index: number, value: QueryValue) => void;
  path: string;
  types: Types;
  error: FieldProps["error"];
  depth: number;
}) {
  return (
    <div id={id} role="group" aria-label={name} className={nested}>
      {of.map((t, i) => (
        <Sub
          key={i}
          label={String(i)}
          hint={typeLabel(t)}
          id={`${id}.${i}`}
          name={`${name} ${i}`}
          type={t}
          value={items[i] ?? null}
          onChange={(v) => setItem(i, v)}
          path={fieldPath(path, i)}
          types={types}
          error={error}
          depth={depth}
        />
      ))}
    </div>
  );
}

function NamedControl({
  id,
  name,
  named,
  value,
  onChange,
  path,
  types,
  error,
  depth,
  invalid,
}: Omit<FieldProps, "type" | "depth"> & { named: QueryNamedType; depth: number; invalid: boolean }) {
  switch (named.kind) {
    case "struct": {
      const fields = value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
      return (
        <div id={id} role="group" aria-label={name} className={nested}>
          {named.fields.map((f) => (
            <Sub
              key={f.name}
              label={f.name}
              hint={typeLabel(f.type)}
              id={`${id}.${f.name}`}
              name={`${name} ${f.name}`}
              type={f.type}
              value={fields[f.name] ?? null}
              onChange={(v) => onChange({ ...fields, [f.name]: v })}
              path={fieldPath(path, f.name)}
              types={types}
              error={error}
              depth={depth}
            />
          ))}
        </div>
      );
    }
    case "tupleStruct": {
      const items = Array.isArray(value) ? value : [];
      return (
        <Positions
          id={id}
          name={name}
          of={named.fields}
          items={items}
          setItem={(index, v) => onChange(named.fields.map((_, i) => (i === index ? v : (items[i] ?? null))))}
          path={path}
          types={types}
          error={error}
          depth={depth}
        />
      );
    }
    case "union": {
      const chosen = value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
      const unionCase = named.cases.find((c) => c.name === chosen.case);
      const values = Array.isArray(chosen.values) ? chosen.values : [];
      return (
        <div className="flex flex-col gap-3">
          <select
            id={id}
            aria-label={name}
            aria-invalid={invalid || undefined}
            className={cn(selectClass, "font-mono")}
            value={unionCase?.name ?? ""}
            onChange={(e) => {
              const next = named.cases.find((c) => c.name === e.target.value);
              if (next) onChange(emptyUnion(next, types, depth));
            }}
          >
            {named.cases.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          {unionCase && unionCase.values.length > 0 && (
            <Positions
              id={`${id}:values`}
              name={`${name} ${unionCase.name}`}
              of={unionCase.values}
              items={values}
              setItem={(index, v) =>
                onChange({
                  case: unionCase.name,
                  values: unionCase.values.map((_, i) => (i === index ? v : (values[i] ?? null))),
                })
              }
              path={path}
              types={types}
              error={error}
              depth={depth}
            />
          )}
        </div>
      );
    }
    case "enum":
      return (
        <select
          id={id}
          aria-label={name}
          aria-invalid={invalid || undefined}
          className={cn(selectClass, "font-mono")}
          value={String(value ?? "")}
          onChange={(e) => onChange(Number(e.target.value))}
        >
          {named.cases.map((c) => (
            <option key={c.name} value={c.value}>
              {c.name}
            </option>
          ))}
        </select>
      );
  }
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="w-fit cursor-pointer" onClick={onClick}>
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="shrink-0 cursor-pointer text-dim"
      aria-label={label}
      onClick={onClick}
    >
      <X aria-hidden="true" />
    </Button>
  );
}
