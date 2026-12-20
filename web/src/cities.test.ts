import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { catalog, nearby, unpack } from "./cities";
import { City, Snapshot, routes } from "@ptl/shared";
const rows = unpack(gunzipSync(readFileSync("web/src/assets/cities.bin")));
const find = catalog(rows);
it("ranks exact names, prefixes, word starts and substrings in population order", () => {
  const search = catalog(
    ["Alta", "New Al", "Bali", "Al", "Alpine", "Lake"].map((name, i) => ({
      name,
      population: i,
      country: "US",
      region: i === 5 ? "Alaska" : "West",
      lat: 1,
      lon: 2,
    })),
  );
  expect(search("al").map((r) => r.name)).toEqual([
    "Al",
    "Alpine",
    "Alta",
    "Lake",
    "New Al",
    "Bali",
  ]);
  expect(find("a")).toHaveLength(8);
  const multi = catalog(
    ["North West End", "North End Bay", "North End"].map((name, i) => ({
      name,
      population: 5 - i,
      lat: 0,
      lon: 0,
      country: "Island",
    })),
  );
  expect(multi("north end").map((r) => r.name)).toEqual([
    "North End",
    "North End Bay",
    "North West End",
  ]);
  expect(find("Qzxzzqqq")).toEqual([]);
  expect(find("springfield illinois united states")[0]?.region).toBe(
    "Illinois",
  );
  expect(find("springfield missouri")[0]?.region).toBe("Missouri");
});
it("finds cities and villages in the packed asset", () => {
  for (const name of [
    "Guntur",
    "Vijayawada",
    "Tenali",
    "Narasaraopet",
    "Visakhapatnam",
    "Hyderabad",
    "Bengaluru",
    "Mumbai",
    "Zürich",
    "São Paulo",
    "Kuala Lumpur",
    "Nuuk",
    "Pippara",
    "Yārāda",
    "Pallevāda",
  ]) {
    const results = find(name);
    expect(results[0]?.name, name).toBe(name);
    results.forEach((c) => City.parse(c));
  }
  expect(find("  tEnAli,   ANDHRA ")[0]).toMatchObject({
    name: "Tenali",
    region: "Andhra Pradesh",
    country: "India",
  });
  expect(find("zurich")[0]?.name).toBe("Zürich");
  expect(find("sao paulo")[0]?.name).toBe("São Paulo");
  expect(find("Bangalore")[0]?.name).toBe("Bengaluru");
  expect(find("sao paulo")[0]?.lon).toBeCloseTo(-46.63, 1);
});
it("keeps a village name with its nearest coordinates and reads legacy snapshots", () => {
  const city = find("Tenali")[0]!;
  const saved = nearby("  Star Hollow ", city);
  const person = { name: "Pine", city: saved };
  expect(routes.join[0].parse(person).city).toEqual({
    ...city,
    name: "Star Hollow",
    nearest: "Tenali",
    approximate: true,
  });
  const id = "AAAAAAA2";
  const snapshot = {
    circle: {
      code: "BBBBBBB2",
      name: "Pines",
      status: "gathering",
      isDemo: false,
    },
    participants: [
      {
        id,
        ...person,
        color: "#abcdef",
        isHost: true,
        isBot: false,
        contributed: true,
      },
    ],
    star: { ownerId: id, state: "held", version: 1, hop: 0 },
    ornaments: [],
    serverNow: 1,
  };
  expect(Snapshot.parse(snapshot).participants[0]?.city).toEqual(saved);
  snapshot.participants[0]!.city = city;
  expect(
    Snapshot.parse(snapshot).participants[0]?.city.approximate,
  ).toBeUndefined();
});
it("rejects unsafe text and coordinates outside the accepted bounds", () => {
  const city = { name: "A", country: "B", lat: -90, lon: 180 };
  expect(City.parse(city)).toEqual(city);
  for (const patch of [
    { lat: 90.01 },
    { lat: -91 },
    { lon: 181 },
    { lon: -181 },
    { name: " " },
    { country: "" },
    { name: "a".repeat(81) },
    { country: "a".repeat(81) },
    { region: "x".repeat(81) },
    { name: "A\n" },
    { country: "a\0b" },
    { region: "<b>" },
    { nearest: "<script>" },
    { approximate: "true" },
  ])
    expect(City.safeParse({ ...city, ...patch }).success).toBe(false);
});
