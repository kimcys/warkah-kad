// Kasih is off the shelf. Keep its engine key and an existing card's selection intact.
export function selectableThemes(themes, current) {
  return themes.filter(({ key }) => key !== "modern-lover" || key === current);
}
