import ts from "typescript";

function parse(code: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
}

/** Relative module specifiers this file imports (`./Foo`, `../components/Bar`) — the edges of the page→component graph. */
export function relativeImports(code: string, fileName = "file.jsx"): string[] {
  const specifiers: string[] = [];
  parse(code, fileName).forEachChild((node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith(".")) {
      specifiers.push(node.moduleSpecifier.text);
    }
  });
  return specifiers;
}

export interface RouteBinding {
  /** URL path, e.g. "/about". */
  route: string;
  /** Module specifier of the page component as imported in App (e.g. "./pages/About"). */
  specifier: string;
}

/** Reads `<Route path="/x" element={<Page />} />` from the router file and resolves each Page to the import it came from. */
export function parseRoutes(appCode: string, fileName = "App.jsx"): RouteBinding[] {
  const source = parse(appCode, fileName);
  const importedFrom = new Map<string, string>();
  source.forEachChild((node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.importClause?.name) {
      importedFrom.set(node.importClause.name.text, node.moduleSpecifier.text);
    }
  });

  const bindings: RouteBinding[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === "Route") {
      let path: string | null = null;
      let component: string | null = null;
      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr)) continue;
        const name = attr.name.getText();
        const init = attr.initializer;
        if (name === "path" && init && ts.isStringLiteral(init)) path = init.text;
        if (name === "element" && init && ts.isJsxExpression(init) && init.expression) {
          const el = init.expression;
          if (ts.isJsxSelfClosingElement(el)) component = el.tagName.getText();
          else if (ts.isJsxElement(el)) component = el.openingElement.tagName.getText();
        }
      }
      const specifier = component ? importedFrom.get(component) : undefined;
      if (path && specifier) bindings.push({ route: path, specifier });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return bindings;
}
