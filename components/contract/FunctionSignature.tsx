// one function the way its contract declares it: name(input: Type, ...) → Output
export function FunctionSignature({
  fn,
}: {
  fn: { name: string; inputs: Array<{ name: string; label: string }>; outputs: string[] };
}) {
  return (
    <code className="block min-w-0 font-mono text-sm leading-6 break-words">
      <span className="text-contract">{fn.name}</span>
      <span className="text-dim">(</span>
      {fn.inputs.map((input, j) => (
        <span key={input.name}>
          {j > 0 && <span className="text-dim">, </span>}
          {input.name}
          <span className="text-dim">: {input.label}</span>
        </span>
      ))}
      <span className="text-dim">)</span>
      {fn.outputs.length > 0 && <span className="text-dim"> → {fn.outputs.join(", ")}</span>}
    </code>
  );
}
