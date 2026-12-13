import type { GameHudState } from "../core/Engine";

const ORIGIN_LAT = 43.5815;
const ORIGIN_LON = 39.73;
const METRES_PER_DEGREE_LON = 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180);

export class GtaHud {
  private district: HTMLElement;
  private coords: HTMLElement;
  private speed: HTMLElement;
  private wanted: HTMLElement;
  private wantedMessage: HTMLElement;
  private population: HTMLElement;
  private street: HTMLElement;

  constructor(root: HTMLElement) {
    this.district = root.querySelector("#district")!;
    this.coords = root.querySelector("#coordinates")!;
    this.speed = root.querySelector("#speed")!;
    this.wanted = root.querySelector("#wanted")!;
    this.wantedMessage = root.querySelector("#wanted-message")!;
    this.population = root.querySelector("#population")!;
    this.street = root.querySelector("#street-name")!;
  }

  update(position: GameHudState) {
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
    this.speed.textContent = String(position.speedKmh);
    this.wanted.textContent = "★".repeat(position.stars) + "☆".repeat(5 - position.stars);
    this.wantedMessage.textContent = position.message;
    this.population.textContent = `${position.cars} CARS · ${position.peds} PEOPLE`;
    this.street.textContent = position.roadName || (position.drifting ? "DRIFTING" : "СОЧИ");
    if (position.drifting && position.roadName) this.street.textContent += " · DRIFT";
  }
}
