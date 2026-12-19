import { useId, useRef, useState } from "react";
import { loadCities, type catalog } from "./cities";
import { type City } from "@ptl/shared";
import { MapPin, ChevronDown } from "lucide-react";
export function CityPicker({
  city,
  onChange,
}: {
  city?: City;
  onChange: (city?: City) => void;
}) {
  const id = useId(),
    list = id + "-list";
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(false),
    [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = city
    ? ""
    : query.trim().toLowerCase().replace("bangalore", "bengaluru");
  const [search, ready] = useState<ReturnType<typeof catalog>>();
  const [failed, fail] = useState(false);
  function show() {
    setOpen(true);
    if (!search) {
      fail(false);
      void loadCities()
        .then((fn) => ready(() => fn))
        .catch(() => fail(true));
    }
  }
  const results = open && search ? search(q) : [];
  function choose(c: City) {
    onChange(c);
    setQuery([c.name, c.region, c.country].filter(Boolean).join(", "));
    setOpen(false);
    setIndex(0);
  }
  return (
    <div className="picker">
      <label htmlFor={id}>Your city</label>
      <div className="field">
        <MapPin size={18} />
        <input
          ref={input}
          id={id}
          required
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={
            open && results[index] ? list + index : undefined
          }
          value={query}
          placeholder="Search for your city"
          onFocus={(e) => {
            e.target.select();
            setIndex(0);
            show();
          }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
            onChange(undefined);
            show();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (results[index]) choose(results[index]!);
            }
            if (["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              show();
              const next = Math.max(
                0,
                Math.min(
                  results.length - 1,
                  index + (e.key === "ArrowUp" ? -1 : 1),
                ),
              );
              setIndex(next);
              document
                .getElementById(list + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <ChevronDown size={17} />
      </div>
      {open && (
        <div
          className="options"
          id={list}
          role="listbox"
          aria-label="Cities"
          onMouseDown={(e) => e.preventDefault()}
        >
          {results.map((c, i) => (
            <div
              key={i}
              id={list + i}
              role="option"
              aria-selected={i === index}
              onClick={() => choose(c)}
            >
              {c.name},{" "}
              <small>{[c.region, c.country].filter(Boolean).join(", ")}</small>
            </div>
          ))}
          {!results.length && (
            <p role="status">
              {failed
                ? "Close and reopen to reload cities."
                : search
                  ? "Try another spelling or a nearby city."
                  : "Loading cities…"}
            </p>
          )}
        </div>
      )}
      <small>Can’t find your town? Pick the nearest bigger city.</small>
    </div>
  );
}
