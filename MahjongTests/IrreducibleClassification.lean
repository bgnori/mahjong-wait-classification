module

import Mahjong.IrreducibleClassification
public meta import Mahjong.IrreducibleClassification
import Mathlib.Tactic.FinCases

open Mahjong.IrreducibleClassification

private theorem single_tanki (code : MahjongDomain.Int37Index) :
    ((classifyInt37 (({} : Table).insert (1, [2]) 967) [Int.ofNat code.val]).toOption ==
      some { id := 967, codes := [2], profile := "healthy" }) = true := by
  fin_cases code <;> native_decide

private def failsWith (result : Except Failure Result) (expected : Failure) : Bool :=
  match result with
  | .error actual => actual == expected
  | .ok _ => false

public def main : IO Unit := do
  let table ← loadTable "reports"
  let classify := classifyInt37 table
  let reduced := classify [1, 2, 2, 3, 30, 30, 30, 31, 31, 31, 32, 32, 32]
  unless reduced.toOption ==
      some { id := 5, codes := [21, 26], profile := "ambiguityOnly" } do
    throw <| IO.userError s!"meld reduction should reach the stable class of 1223m: {repr reduced}"
  unless (classify [1, 1, 1, 4]).toOption ==
      some { id := 967, codes := [2], profile := "healthy" } do
    throw <| IO.userError "reducible tanki should reach the stable one-tile base class"
  let tanki : Result := { id := 967, codes := [2], profile := "healthy" }
  for code in [:37] do
    unless (classify [Int.ofNat code]).toOption == some tanki do
      throw <| IO.userError s!"direct tanki classification differs for tile {code}"
  unless failsWith (classify []) .invalidHand &&
      failsWith (classify [1, 1]) .invalidHand &&
      failsWith (classify [-1]) .invalidHand &&
      failsWith (classify [37]) .invalidHand do
    throw <| IO.userError "unsupported sizes or invalid single-tile codes changed"
  let red := (classify [3, 4, 0, 5]).toOption
  unless red.isSome && red == (classify [3, 4, 5, 5]).toOption &&
      failsWith (classify [0, 0, 3, 4]) .invalidHand &&
      failsWith (classify [37, 1, 2, 3]) .invalidHand &&
      failsWith (classify [30, 30, 30, 30]) .notTenpai do
    throw <| IO.userError "Int37 normalization or input failure classification changed"
  let healthy := classify [12, 13, 13, 13, 13, 14, 15, 17, 17, 17]
  let ambiguous := classify [23, 23, 23, 25, 26, 26, 26, 26, 27, 28]
  match healthy, ambiguous with
  | .ok a, .ok b =>
    unless a.id == b.id && a.codes == b.codes &&
        a.profile == "healthy" && b.profile == "ambiguityOnly" do
      throw <| IO.userError "profiles should distinguish hands with the same stable class ID"
  | _, _ => throw <| IO.userError s!"expected two classifications: {repr (healthy, ambiguous)}"
