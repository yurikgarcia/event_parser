import * as fs from "fs";

interface EventJson {
  description: string;
  end_time: string;
  id: number;
  start_time: string;
  statustype: string;
  statusvalue: string;
}

const DEFAULT_YEAR = 2026;

// Order: first events.csv, then events.sept-nov.csv
const INPUT_FILES = ["Cape Transport Log 2026 (csv).csv"];

function main() {
  const results: EventJson[] = [];
  let globalIndex = 0;

  for (const file of INPUT_FILES) {
    if (!fs.existsSync(file)) {
      console.warn(`⚠️ Skipping missing file: ${file}`);
      continue;
    }

    const raw = fs.readFileSync(file, "utf8");

    const lines: string[] = raw
      .split(/\r?\n/)
      .map((l: string) => l.trim().replace(/^,+|,+$/g, "").trim())
      .filter((l: string) => l.length > 0);

    lines.forEach((line: string) => {
      const event = parseLine(line, globalIndex, file);
      if (event) {
        results.push(event);
        globalIndex++;
      }
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

function parseLine(line: string, index: number, sourceFile: string): EventJson | null {
  // Require: MM-DD @ HHHHl  <location> to <location>
  const isEventRow =
    /\d{1,2}-\d{1,2}\s*@\s*\d{3,4}L/i.test(line) &&
    /\s+\S.*?\s+to\s+\S/i.test(line);

  if (!isEventRow) return null;

  const dateTimeMatch = line.match(/(\d{1,2})-(\d{1,2})\s*@\s*(\d{3,4})L/i);

  if (!dateTimeMatch) return null;

  const [, monthStr, dayStr, rawTimeMatch] = dateTimeMatch;

  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  let rawTime: string = rawTimeMatch;

  rawTime = rawTime.padStart(4, "0");

  const hour = parseInt(rawTime.slice(0, 2), 10);
  const minute = parseInt(rawTime.slice(2), 10);

  const start = new Date(
    Date.UTC(DEFAULT_YEAR, month - 1, day, hour, minute, 0)
  );

  // Duration parsing
  let durationMinutes = 0;
  const durationPattern = /(\d+)\s*(Hr|Hour|Hours|Min|Minute|Minutes)/gi;

  let match: RegExpExecArray | null;
  while ((match = durationPattern.exec(line)) !== null) {
    const value = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();

    if (unit.startsWith("hr")) durationMinutes += value * 60;
    else durationMinutes += value;
  }

  if (durationMinutes === 0) durationMinutes = 60;

  const end = new Date(start.getTime() + durationMinutes * 60_000);

  // Escort / Bridge logic
  let statustype = "ESCORT REQUIRED";
  let statusvalue = "Escorted by CCSFS Security";

  if (/\(SELF ESCORT\)/i.test(line)) {
    statustype = "SELF ESCORT";
    statusvalue = "N/A";
  } else if (/\(BRIDGE\)/i.test(line)) {
    statustype = "BRIDGE";
    statusvalue = "N/A";
  }

  return {
    description: line,
    start_time: iso(start),
    end_time: iso(end),
    id: index,
    statustype,
    statusvalue,
  };
}

function iso(d: Date): string {
  return d.toISOString().replace(".000Z", "Z");
}

main();
