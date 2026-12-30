import { FIELD } from "./styles";
import type { Household, HouseholdChoice } from "./types";

type Props = {
  households: Household[];
  value: HouseholdChoice;
  onChange: (value: HouseholdChoice) => void;
};

// Meglévő háztartás, vagy egy új, amelyet majd az első tagja nevez el.
export function HouseholdPicker({ households, value, onChange }: Props) {
  return (
    <select
      aria-label="Háztartás"
      value={"id" in value ? value.id : "new"}
      onChange={(e) =>
        onChange(
          e.target.value === "new"
            ? { new: true }
            : { id: Number(e.target.value) },
        )
      }
      className={FIELD}
    >
      <option value="new">Új, üres háztartás</option>
      {households.map((household) => (
        <option key={household.id} value={household.id}>
          {household.name}
        </option>
      ))}
    </select>
  );
}
