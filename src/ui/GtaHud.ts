import type { WorldPosition } from "../types";

const ORIGIN_LAT = 43.5815;
const ORIGIN_LON = 39.73;
const METRES_PER_DEGREE_LON = 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180);

export class GtaHud {
  private district: HTMLElement;
  private coords: HTMLElement;

  constructor(root: HTMLElement) {
    this.district = root.querySelector("#district")!;
    this.coords = root.querySelector("#coordinates")!;
  }

  update(position: WorldPosition) {
    const latitude = ORIGIN_LAT - position.z / 111320;
    const longitude = ORIGIN_LON + position.x / METRES_PER_DEGREE_LON;

    if (latitude > 43.84) this.district.textContent = "ЛАЗАРЕВСКОЕ";
    else if (latitude > 43.68) this.district.textContent = "ЛОО • ВАРДАНЕ";
    else if (latitude > 43.62 && longitude < 39.7) this.district.textContent = "ДАГОМЫС";
    else if (longitude > 39.9 || latitude < 43.47) this.district.textContent = "АДЛЕР • ИМЕРЕТИНКА";
    else if (longitude > 39.82) this.district.textContent = "ХОСТА • КУДЕПСТА";
    else if (longitude < 39.68) this.district.textContent = "МАМАЙКА";
    else if (longitude > 39.75) this.district.textContent = "СВЕТЛАНА • МАЦЕСТА";
    else this.district.textContent = "ЦЕНТРАЛЬНЫЙ СОЧИ";

    this.coords.textContent = `${latitude.toFixed(4)}° N  ${longitude.toFixed(4)}° E`;
  }
}
