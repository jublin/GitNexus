import { describe, expect, it } from 'vitest';
import type { BindingRef, ParsedFile, ScopeResolutionIndexes, SymbolDefinition } from 'gitnexus-shared';
import { populateCsharpNamespaceSiblings } from '../../../../src/core/ingestion/languages/csharp/namespace-siblings.js';

const range = Object.freeze({ startLine: 1, startCol: 0, endLine: 1, endCol: 1 });

function classDef(filePath: string, name: string): SymbolDefinition {
  return {
    nodeId: `Class:${filePath}:${name}`,
    type: 'Class',
    name,
    qualifiedName: `Demo.${name}`,
    filePath,
    range,
  } as SymbolDefinition;
}

function parsedFile(filePath: string, def: SymbolDefinition): ParsedFile {
  const moduleId = `scope:${filePath}:module`;
  return {
    filePath,
    moduleScope: moduleId,
    parsedImports: [],
    referenceSites: [],
    localDefs: [def],
    scopes: [
      {
        id: moduleId,
        kind: 'Module',
        parent: null,
        range,
        bindings: new Map(),
        typeBindings: new Map(),
        ownedDefs: [],
      },
      {
        id: `scope:${filePath}:class`,
        kind: 'Class',
        parent: moduleId,
        range,
        bindings: new Map(),
        typeBindings: new Map(),
        ownedDefs: [def],
      },
    ],
  } as ParsedFile;
}

describe('populateCsharpNamespaceSiblings', () => {
  it('writes namespace siblings to augmentations without mutating frozen finalized bindings', () => {
    const fileA = 'A.cs';
    const fileB = 'B.cs';
    const existingDef = classDef(fileA, 'ExistingOther');
    const otherDef = classDef(fileB, 'Other');
    const parsedA = parsedFile(fileA, classDef(fileA, 'A'));
    const parsedB = parsedFile(fileB, otherDef);
    const moduleA = parsedA.moduleScope;
    const existingBinding: BindingRef = { def: existingDef, origin: 'import' };
    const frozenBindings = Object.freeze([existingBinding]);
    const bindings = new Map([
      [
        moduleA,
        new Map<string, readonly BindingRef[]>([['Other', frozenBindings]]),
      ],
    ]);
    const bindingAugmentations = new Map<string, Map<string, BindingRef[]>>();

    populateCsharpNamespaceSiblings(
      [parsedA, parsedB],
      { bindings, bindingAugmentations } as unknown as ScopeResolutionIndexes,
      {
        fileContents: new Map([
          [fileA, 'namespace Demo; class A {}'],
          [fileB, 'namespace Demo; class Other {}'],
        ]),
      },
    );

    const finalized = bindings.get(moduleA)?.get('Other');
    expect(finalized).toBe(frozenBindings);
    expect(finalized?.map((b) => b.def.nodeId)).toEqual([existingDef.nodeId]);

    const augmented = bindingAugmentations.get(moduleA)?.get('Other');
    expect(augmented?.map((b) => b.def.nodeId)).toEqual([otherDef.nodeId]);
    expect(Object.isFrozen(augmented)).toBe(false);
  });
});
