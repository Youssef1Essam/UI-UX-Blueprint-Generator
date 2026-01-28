import { hashSignature } from './utils.js';
import { ComponentDefinition, LayoutNode } from './types.js';

function signatureFromNode(node: LayoutNode): string {
  const { tag, styles, textContent } = node;
  return hashSignature([
    tag,
    styles.display,
    styles.layoutType,
    styles.background,
    styles.borderRadius,
    styles.boxShadow,
    styles.color,
    styles.fontFamily,
    styles.fontSize,
    textContent,
  ]);
}

export function detectComponents(root: LayoutNode): Record<string, ComponentDefinition> {
  const map = new Map<string, ComponentDefinition>();

  const visit = (node: LayoutNode) => {
    const sig = signatureFromNode(node);
    if (!map.has(sig)) {
      map.set(sig, {
        id: `cmp-${map.size + 1}`,
        name: node.tag === 'button' ? 'Button' : node.tag === 'a' ? 'Link' : node.tag,
        signature: sig,
        instances: [],
        props: [],
      });
    }
    map.get(sig)!.instances.push(node.id);
    node.children.forEach(visit);
  };

  visit(root);

  // Deduplicate naming for repeated types
  const components: Record<string, ComponentDefinition> = {};
  Array.from(map.values()).forEach((cmp, index) => {
    const name = cmp.name || `Component${index + 1}`;
    components[cmp.id] = { ...cmp, name };
  });

  return components;
}
