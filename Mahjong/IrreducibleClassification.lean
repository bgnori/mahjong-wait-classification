module

public import Lean
public import Mahjong.WaitDecompositionCode
public import MahjongDomain.Tile37

public section

namespace Mahjong.IrreducibleClassification

open Lean MahjongDomain WaitDecompositionCode

abbrev Table := Std.HashMap (Nat × List Nat) Nat

def loadTable (directory : System.FilePath) : IO Table := do
  let mut table : Table := {}
  for (size, filename, count) in
      [(4, "four-tile-direct-report.json", 11), (7, "seven-tile-report.json", 49),
       (10, "ten-tile-report.json", 199), (13, "thirteen-tile-report.json", 708)] do
    let path := directory / filename
    let text ← IO.FS.readFile path
    let lists : List (List Nat) ← IO.ofExcept <| (do
      let report ← Json.parse text
      let groups ← report.getObjValAs? (List Json) "irreducibleGroupsByWaitDecompositionCodes"
      groups.mapM fun (group : Json) => group.getObjValAs? (List Nat) "waitDecompositionCodes").mapError
        (fun error => s!"{path}: {error}")
    let sorted := lists.mergeSort (fun a b => compare a b != .gt)
    if sorted.length != count || sorted.eraseDups.length != count ||
        sorted.any (fun codes => codes.isEmpty || codes.mergeSort != codes) then
      throw <| IO.userError s!"{path}: expected {count} unique sorted decomposition code lists"
    for codes in sorted do
      table := table.insert (size, codes) table.size
  return table.insert (1, [2]) table.size

inductive Failure where
  | invalidHand
  | notTenpai
  | unknown
  | ambiguousReduction
  deriving BEq, Repr

structure Result where
  id : Nat
  codes : List Nat
  profile : String
  deriving BEq, Repr, ToJson

private def profile (tiles : List Tile) : String :=
  let witnesses := waitPathologyWitnesses tiles
  match witnesses.any (·.pathology == .waitSuppression),
      witnesses.any (·.pathology == .redundantAmbiguity) with
  | false, false => "healthy"
  | true, false => "suppressionOnly"
  | false, true => "ambiguityOnly"
  | true, true => "both"

private def terminal (table : Table) (tiles : List Tile) : List Result :=
  let codes := findWaitDecompositionCodes tiles
  match table[(tiles.length, codes)]? with
  | some id => [{ id, codes, profile := profile tiles }]
  | none => []

private def reachable (table : Table) : Nat → List Tile → List Result
  | 0, tiles => terminal table tiles
  | fuel + 1, tiles =>
    match waitCorePreservingMentsuReductions tiles with
    | [] => terminal table tiles
    | reductions => (reductions.flatMap (reachable table fuel)).eraseDups

def classifyInt37 (table : Table) (codes : List Int) : Except Failure Result := do
  unless [1, 4, 7, 10, 13].contains codes.length do throw .invalidHand
  let physical ← codes.mapM fun code =>
    if h : code.toNat < 37 then
      if code < 0 then throw .invalidHand
      else pure (Tile37.ofIndex ⟨code.toNat, h⟩)
    else throw .invalidHand
  let counts := Tile37Counts.ofList physical
  unless Tile37.all.all (fun tile => counts tile ≤ tile.capacity) do throw .invalidHand
  let tiles := physical.map Tile37.normalized
  if (findWaitDecompositionCodes tiles).isEmpty then throw .notTenpai
  -- At most four complete melds can be removed from a 13-tile hand.
  match reachable table 4 tiles with
  | [result] => pure result
  | [] => throw .unknown
  | _ => throw .ambiguousReduction

end Mahjong.IrreducibleClassification
