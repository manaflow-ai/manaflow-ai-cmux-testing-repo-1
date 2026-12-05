import { formatTable } from "./mdtable.js";
const input = document.getElementById("input");
document.getElementById("format").addEventListener("click", () => {
  input.value = formatTable(input.value);
});
