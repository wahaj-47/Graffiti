export type GPropertySpecifiers<T, K extends keyof T> = {
  propertyKey: K;
  type: "number" | "color" | "range";
  label: string;
  min?: number;
  max?: number;
  step?: number;
  get: () => T[K];
  set: (value: T[K]) => void;
};

/**
 * Property decorator. Metadata is stored per class in an OWN `GProps` array —
 * a class never writes into an inherited one, so subclass properties can't
 * leak into parent-class UI surfaces (see getGProps).
 */
export function GProperty<T, K extends keyof T>(
  options: Omit<GPropertySpecifiers<T, K>, "propertyKey" | "get" | "set">,
) {
  return function (target: any, key: string, descriptor: PropertyDescriptor) {
    const ctor = target.constructor;
    if (!Object.prototype.hasOwnProperty.call(ctor, "GProps")) {
      ctor.GProps = [];
    }

    ctor.GProps.push({
      ...options,
      propertyKey: key,
      get: descriptor.get,
      set: descriptor.set,
    });
  };
}

/**
 * Collects the tool's auto-UI properties: every class in the constructor chain
 * (base -> derived) contributes exactly the properties it declares, base
 * properties first.
 */
export function getGProps<T extends { constructor: any }>(instance: T): GPropertySpecifiers<T, keyof T>[] {
  const chain: any[] = [];
  let ctor: any = instance.constructor;
  while (ctor && ctor !== Function.prototype) {
    chain.unshift(ctor);
    ctor = Object.getPrototypeOf(ctor);
  }

  const collected: GPropertySpecifiers<T, keyof T>[] = [];
  for (const c of chain) {
    if (Object.prototype.hasOwnProperty.call(c, "GProps")) {
      collected.push(...(c.GProps as GPropertySpecifiers<T, keyof T>[]));
    }
  }

  return collected.map((prop) => {
    return {
      ...prop,
      get: prop.get.bind(instance),
      set: prop.set.bind(instance),
    };
  });
}