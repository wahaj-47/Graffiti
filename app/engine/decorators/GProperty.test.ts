import { describe, expect, it } from "vitest";
import { GProperty, getGProps } from "./GProperty";

class Base {
  value = 0;

  @GProperty({ type: "number", label: "Base prop" })
  get baseProp() {
    return this.value;
  }

  set baseProp(v: number) {
    this.value = v;
  }
}

class Derived extends Base {
  extra = "#ffffff";

  @GProperty({ type: "color", label: "Derived prop" })
  get derivedProp() {
    return this.extra;
  }

  set derivedProp(v: string) {
    this.extra = v;
  }
}

describe("GProperty inheritance", () => {
  it("gives each class only the properties it declares", () => {
    expect(getGProps(new Base()).map((p) => p.label)).toEqual(["Base prop"]);
  });

  it("does not leak subclass properties into the parent", () => {
    // Regression guard: the decorator used to push into the nearest inherited
    // array, so a subclass property appeared on every instance of the parent.
    expect(getGProps(new Derived()).map((p) => p.label)).toEqual(["Base prop", "Derived prop"]);
    expect(getGProps(new Base()).map((p) => p.label)).toEqual(["Base prop"]);
  });

  it("reads and writes through the chain", () => {
    const d = new Derived();
    const props = getGProps(d);
    props.find((p) => p.label === "Derived prop")!.set("#123456");
    expect(d.extra).toBe("#123456");
    props.find((p) => p.label === "Base prop")!.set(5);
    expect(d.value).toBe(5);
  });
});