import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Linter } from "eslint";

const root = fileURLToPath(new URL("../", import.meta.url));

const escapeModule = "src/core/mvp-export.js";
const numericValues = {
  // Actual array lengths from the supplied source and occurrence lists.
  "src/features/phase-ask.js": new Set(["state.suppliedSources.length"]),
  "src/reference-ui.js": new Set(["occurrences.length"]),
  // Coordinates from the renderer's local numeric position table and path math.
  "src/features/svg-connections.js": new Set([
    "p.x",
    "p.y",
    "sx.toFixed(1)",
    "sy.toFixed(1)",
    "mx.toFixed(1)",
    "my.toFixed(1)",
    "ex.toFixed(1)",
    "ey.toFixed(1)",
  ]),
};
const property = (node) =>
  node?.type === "MemberExpression" ? (node.computed ? node.property.value : node.property.name) : undefined;

function binding(source, node, name = node.name) {
  for (let scope = source.getScope(node); scope; scope = scope.upper) {
    if (scope.set.has(name)) return scope.set.get(name);
  }
}

function* returns(source, node) {
  if (node.type === "ReturnStatement") {
    if (node.argument) yield node.argument;
    return;
  }
  if (/Function/.test(node.type)) return;
  for (const key of source.visitorKeys[node.type]) {
    for (const child of [node[key]].flat()) {
      if (child) yield* returns(source, child);
    }
  }
}

function importedBinding(file, definition) {
  if (definition?.type !== "ImportBinding" || definition.node.type !== "ImportSpecifier") return {};
  return {
    name: definition.node.imported.name,
    target: path.posix.join(path.posix.dirname(file), definition.parent.source.value),
  };
}

function exportedDefinition(source, name) {
  const declaration = source?.ast.body.find(
    (item) =>
      item.type === "ExportNamedDeclaration" &&
      (item.declaration?.id?.name === name || item.declaration?.declarations?.some((entry) => entry.id.name === name)),
  );
  return declaration && binding(source, declaration.declaration, name)?.defs[0]?.node;
}

function checkModules(files) {
  const linter = new Linter();
  const modules = new Map();
  const sinks = [];
  const failures = [];

  for (const [file, text] of files) {
    const messages = linter.verify(
      text,
      {
        plugins: {
          guard: {
            rules: {
              collect: {
                create({ sourceCode }) {
                  modules.set(file, sourceCode);
                  return {
                    AssignmentExpression(node) {
                      if (property(node.left) === "innerHTML") sinks.push([file, node.right]);
                    },
                  };
                },
              },
            },
          },
        },
        rules: { "guard/collect": "error" },
      },
      { allowInlineConfig: false },
    );
    for (const { line, column, message } of messages) {
      failures.push({ file, line, column, expression: message });
    }
  }

  const checked = new WeakSet();
  function check(file, node) {
    if (checked.has(node)) return;
    checked.add(node);
    const source = modules.get(file);
    const inspect = (child) => check(file, child);
    const variable = (identifier) => binding(source, identifier);
    const expression = source.getText(node);
    if (numericValues[file]?.has(expression)) return;
    switch (node.type) {
      case "Literal":
        return;
      case "TemplateLiteral":
        node.expressions.forEach(inspect);
        return;
      case "ConditionalExpression":
        inspect(node.consequent);
        inspect(node.alternate);
        return;
      case "LogicalExpression":
        // A falsy left branch of && can only render an empty string, null, undefined, false, NaN or zero.
        if (node.operator !== "&&") inspect(node.left);
        inspect(node.right);
        return;
      case "UnaryExpression":
        // Unary operators yield primitives or one of the fixed typeof strings.
        return;
      case "BinaryExpression":
        if (node.operator === "+") {
          inspect(node.left);
          inspect(node.right);
        }
        return;
      case "ArrayExpression":
        node.elements.filter(Boolean).forEach(inspect);
        return;
      case "Identifier": {
        const bound = variable(node);
        const definition = bound?.defs[0];
        const callback = definition?.node;
        // Array.map supplies the second parameter as an integer index.
        if (
          definition?.type === "Parameter" &&
          callback.params[1] === definition.name &&
          callback.parent.type === "CallExpression" &&
          callback.parent.arguments[0] === callback &&
          property(callback.parent.callee) === "map" &&
          !bound.references.some((ref) => ref.isWrite())
        )
          return;
        const writes = bound?.references.filter((ref) => ref.isWrite()) ?? [];
        if (writes.length && writes.every((ref) => ref.writeExpr && ref.isWriteOnly())) {
          writes.forEach((ref) => inspect(ref.writeExpr));
          return;
        }
        break;
      }
      case "MemberExpression": {
        if (node.object.type !== "Identifier") break;
        const { target, name } = importedBinding(file, variable(node.object)?.defs[0]);
        // Only literal SVG strings from the frozen source-controlled icon table.
        if (target === "src/features/topic-starters.js" && name === "ICONS") {
          const iconTable = exportedDefinition(modules.get(target), name)?.init;
          const icons = iconTable?.arguments?.[0];
          const icon = icons?.properties?.find((entry) => !entry.computed && entry.key?.name === property(node));
          if (icon?.value?.type === "Literal" && typeof icon.value.value === "string") return;
        }
        break;
      }
      case "CallExpression": {
        const { callee, arguments: args } = node;
        if (callee.type === "Identifier") {
          const bound = variable(callee);
          const definition = bound?.defs[0];
          const { target, name } = importedBinding(file, definition);
          // These helpers emit entity-escaped text or a CSS palette token.
          if (target === escapeModule && ["escapeHtml", "safeLayerColor"].includes(name)) return;
          // The reference inspector is in a separate dependency layer and escapes locally.
          if (
            file === "src/reference-ui.js" &&
            callee.name === "escapeHtml" &&
            definition?.parent?.kind === "const" &&
            bound.scope.block.id?.name === "attachReferenceUi"
          )
            return;
          if (callee.name === "Boolean" && !definition) return;
          const exported = exportedDefinition(modules.get(target), name);
          const importedFunction = exported?.type === "VariableDeclarator" ? exported.init : exported;
          if (importedFunction && /Function/.test(importedFunction.type)) {
            check(target, importedFunction);
            return;
          }
          const fn = definition?.type === "FunctionName" ? definition.node : definition?.node.init;
          if (fn && /Function/.test(fn.type) && !bound.references.some((ref) => ref.isWrite() && !ref.init)) {
            inspect(fn);
            return;
          }
        }
        if (
          ["min", "max"].includes(property(callee)) &&
          callee.object.name === "Math" &&
          !variable(callee.object)?.defs.length
        )
          return;
        if (property(callee) === "join" && args.length === 1 && args[0].type === "Literal") {
          inspect(callee.object);
          return;
        }
        if (property(callee) === "map" && /Function/.test(args[0]?.type)) {
          inspect(args[0]);
          return;
        }
        if (property(callee) === "filter" && args[0]?.name === "Boolean" && !variable(args[0])?.defs.length) {
          inspect(callee.object);
          return;
        }
        break;
      }
      case "ArrowFunctionExpression":
      case "FunctionExpression":
      case "FunctionDeclaration":
        if (node.body.type === "BlockStatement") {
          for (const result of returns(source, node.body)) inspect(result);
        } else {
          inspect(node.body);
        }
        return;
    }
    failures.push({
      file,
      line: node.loc.start.line,
      column: node.loc.start.column + 1,
      expression,
    });
  }
  for (const [file, value] of sinks) check(file, value);
  return failures;
}

// Keep regression cases local to the checker and independent of UI copy.
const fixtures = new Map([
  ["src/core/mvp-export.js", "export const escapeHtml = String;"],
  [
    "src/render.js",
    [
      'import { escapeHtml } from "./core/mvp-export.js";',
      'export const render = (data) => `<div>${data.map(x => `<b>${x.label}</b>`).join("")}</div>`;',
      "export const escaped = (value) => `<p>${escapeHtml(value)}</p>`;",
    ].join("\n"),
  ],
  [
    "src/sink.js",
    [
      'import { render, escaped } from "./render.js";',
      "host.innerHTML = render(data);",
      'host["innerHTML"] = escaped(data);',
      'let markup = ""; markup = `<p>${data.title}</p>`; host.innerHTML = markup;',
      "host.textContent = `<p>${data.title}</p>`;",
      "{ const escapeHtml = x => x; host.innerHTML = `<p>${escapeHtml(data)}</p>`; }",
      'const renderLocal = () => `<b>${t("label")} ${data.value}</b>`;',
      "host.innerHTML = renderLocal();",
    ].join("\n"),
  ],
]);
assert.deepEqual(
  checkModules(fixtures)
    .map(({ file, line, expression }) => [file, line, expression])
    .sort(),
  [
    ["src/render.js", 2, "x.label"],
    ["src/sink.js", 4, "data.title"],
    ["src/sink.js", 6, "x"],
    ["src/sink.js", 7, "data.value"],
    ["src/sink.js", 7, 't("label")'],
  ],
);

const sources = new Map(
  fs
    .readdirSync(path.join(root, "src"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js") && !entry.name.endsWith("-schema-validator.js"))
    .map((entry) => {
      const absolute = path.join(entry.parentPath, entry.name);
      return [path.relative(root, absolute).split(path.sep).join("/"), fs.readFileSync(absolute, "utf8")];
    }),
);
const failures = checkModules(sources);
for (const { file, line, column, expression } of failures) {
  console.error(`${file}:${line}:${column} Escape HTML interpolation: ${expression}`);
}
if (failures.length) process.exitCode = 1;
else console.log("HTML escape guard passed.");
