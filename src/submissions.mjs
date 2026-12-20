// Codex V3 ab23669e5c3107ec4c9f362d5cd74c2586c029ddf776a79e44fcd55a3335e972
export const codexPilot=(()=>{const exports=Object.create(null);
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPilot = createPilot;
const { abs, sin, cos, atan, atan2, sqrt, tanh, min, max, floor, ceil } = Math;
const clamp = (x, lo, hi) => max(lo, min(hi, x));
const angle = (x) => atan2(sin(x), cos(x));
const lock = (u) => clamp(atan(33 / (u * u + 56)) + .049, .055, .53);
// Состояние в неподвижной системе машины на начало расчёта.
// x, z, курс, продольная и боковая скорости, скорость рыскания,
// угол передних колёс, фильтр продольного ускорения. Затем руль и педаль.
// N — число переменных состояния, D включает управление, H — горизонт.
const N = 8, D = 10, H = 21;
const vec = (n) => new Float64Array(n);
const array = (n, size) => Array.from({ length: n }, () => vec(size));
const eps = [0, 0, 0, .002, .001, .0001, .00002, .002, .0003, .0004];
// Модель для перебора команд. Тягу оцениваем по скорости, поскольку
// передача и обороты не наблюдаются. Состояние уточняется каждые 1/30 с.
function predict(s, next, dt, grip) {
    let x = s[0], z = s[1], yaw = s[2], u = s[3], v = s[4], w = s[5], delta = s[6], load = s[7];
    const mu = 1.32 * grip;
    const steer = s[8], pedal = s[9];
    const n = ceil(dt * (u < 15 ? 90 : 60) - .0001);
    const h = dt / n, rack = 1 - (1 - 7.4 / 120) ** (120 * h);
    const filter = 1 - .915 ** (120 * h);
    for (let j = 0; j < n; j++) {
        // Удельные нагрузки на оси и эллипсы сцепления.
        const u2 = u * u, transfer = clamp(.48 / 2.7 * load, -2.02, 1.84);
        const front = mu * (5.414 - transfer + .000284 * u2);
        const rear = mu * (4.396 + transfer + .000376 * u2);
        const thrust = max(0, pedal) * min(10, (202 + clamp((u - 30) * 1.3, -17, 19)) / max(10, u));
        const brake = min(0, pedal) * 14.8;
        const xf = clamp(.31 * thrust + .615 * brake, -.94 * front, .94 * front);
        const xr = clamp(.69 * thrust + .385 * brake, -.94 * rear, .94 * rear);
        const turn = clamp((steer * lock(u) - delta) * rack, -1.62 * h, 1.62 * h);
        const wheel = delta + .62 * turn;
        delta += turn;
        const inv = 1 / max(u, 6);
        const yf = sqrt(front * front - xf * xf) * tanh(10.5 * (wheel - atan((v + 1.21 * w) * inv)));
        const yr = sqrt(rear * rear - xr * xr) * tanh(-12.1 * atan((v - 1.49 * w) * inv));
        const c = cos(wheel), b = sin(wheel), fy = yf * c + xf * b;
        const ax = xf * c - yf * b + xr - .000318 * u2 - .128 - .67 * clamp(1 - pedal * 30, 0, 1);
        const dw = (1.21 * fy - 1.49 * yr) * .62115;
        const cap = 15.54 * grip * inv;
        w = clamp(w + dw * h, -cap, cap);
        v += (fy + yr - w * u) * h;
        v *= 1 - h * clamp((abs(v) - 2.5) * .8, 0, 3);
        u = max(3, u + h * (ax + w * v));
        load += filter * (ax - load);
        yaw += w * h;
        const sn = sin(yaw), cs = cos(yaw);
        x += h * (u * sn + v * cs);
        z += h * (u * cs - v * sn);
    }
    next[0] = x;
    next[1] = z;
    next[2] = yaw;
    next[3] = u;
    next[4] = v;
    next[5] = w;
    next[6] = delta;
    next[7] = load;
}
// Переводим наблюдения в координаты вдоль и поперёк дороги.
// Скорость относительно земли не зависит от угла машины к трассе.
class Traffic {
    objects = [];
    // Расстояние до конца участка, на котором обгон пришлось отложить.
    hold = 0;
    update(input, tx, tz) {
        const { road, dt } = input;
        const previous = this.objects;
        this.objects = [];
        for (const o of input.nearby) {
            let d = 0, offset = 0, dir = 0, best = Infinity;
            for (let i = 0; i < 24; i++) {
                const a = road[i], b = road[i + 1];
                const from = (o.x - a.x) * tx[i] + (o.z - a.z) * tz[i];
                const to = (b.x - o.x) * tx[i + 1] + (b.z - o.z) * tz[i + 1];
                const f = clamp(from / max(1, from + to), i === 0 ? -3 : 0, 1);
                const x = o.x - a.x - f * (b.x - a.x), z = o.z - a.z - f * (b.z - a.z);
                const distance = x * x + z * z;
                if (distance < best) {
                    best = distance;
                    d = 5 * (i + f);
                    dir = atan2(tx[i] + f * (tx[i + 1] - tx[i]), tz[i] + f * (tz[i + 1] - tz[i]));
                    offset = x * cos(dir) - z * sin(dir);
                }
            }
            if (d < -10)
                continue;
            const moving = o.kind === 'car';
            const speed = moving ? Math.hypot(input.speed + o.vz, input.lateralSpeed + o.vx) : 0;
            if (moving && d < -6)
                continue;
            const a = abs(cos(dir)), b = abs(sin(dir));
            // Вблизи 45° проекции габаритов почти совпадают.
            let width = (o.halfWidth + o.halfLength) / (2 * (a + b)) + .15;
            let length = width;
            if (abs(a - b) > .1) {
                width = (a * o.halfWidth - b * o.halfLength) / (a * a - b * b);
                length = (a * o.halfLength - b * o.halfWidth) / (a * a - b * b);
            }
            // У контрольной машины постоянные габариты в осях трассы.
            if (moving) {
                width = 1.04;
                length = 2.31;
            }
            const old = previous.find(p => p.moving === moving && abs(p.offset - offset) < .6 &&
                abs(p.d + (speed - input.speed) * dt - d) < 3);
            // Оценка ускорения по соседним наблюдениям, без знания графика.
            const acceleration = old ? .7 * old.acceleration + .3 * (speed - old.speed) / dt : 0;
            const side = old?.side ?? 0;
            this.objects.push({ d, offset, speed, acceleration, width, length, side, moving });
        }
        this.choose(input);
    }
    // Допустимый диапазон положений центра нашей машины вдоль манёвра.
    corridor(input, start, end) {
        let edge = 6.25;
        for (const p of input.road) {
            if (p.ahead >= start - 3 && p.ahead <= end + 3)
                edge = min(edge, p.halfWidth - 1.85);
        }
        return edge;
    }
    choose(input) {
        const speed = max(1, input.speed);
        const advance = speed * cos(input.headingError) - input.lateralSpeed * sin(input.headingError);
        this.hold = max(0, this.hold - advance * input.dt);
        let car;
        for (const box of this.objects) {
            if (box.moving) {
                // Пока машины рядом, не пересекаем траекторию соседа.
                const separation = input.offset - box.offset;
                if (!box.side || (box.d < 8 && abs(separation) > 1.5))
                    box.side = abs(separation) > .8 ? Math.sign(separation) : box.offset > 0 ? -1 : 1;
                if (box.d >= 8 && (!car || box.d < car.d))
                    car = box;
                continue;
            }
            if (box.side)
                continue;
            const available = this.corridor(input, box.d - 6, box.d + 6);
            // Для почти центрального блока учитываем текущую полосу и
            // направление изгиба, если с обеих сторон остаётся место.
            const i = clamp(Math.round(box.d / 5), 1, 23);
            const near = input.road[i - 1], here = input.road[i], far = input.road[i + 1];
            const bend = angle(atan2(far.x - here.x, far.z - here.z) - atan2(here.x - near.x, here.z - near.z));
            const bias = clamp(.15 * input.offset + 5 * bend, -.85, .85);
            box.side = box.offset < bias && available - box.offset > box.width + 1.8 ? 1 : -1;
            if (box.offset + available < box.width + 1.8)
                box.side = 1;
            // При близких барьерах проверяем, можно ли проехать оба
            // с одной стороны, не перестраиваясь между ними.
            for (const other of this.objects) {
                if (other === box || other.moving || abs(box.d - other.d) > 23 || !other.side)
                    continue;
                if (other.side !== box.side) {
                    const left = available + min(box.offset - box.width, other.offset - other.width);
                    const right = available - max(box.offset + box.width, other.offset + other.width);
                    if (max(left, right) > 2.1)
                        box.side = other.side = left > right ? -1 : 1;
                }
            }
        }
        if (!car) {
            this.hold = 0;
            return;
        }
        if (car.d > this.hold)
            this.hold = 0;
        // Оценка окна обгона по относительной скорости и ожидаемому
        // разгону. При сближении пересчитывается на каждом такте.
        const relative = speed - car.speed;
        const gain = clamp((48 - speed) * .25, .1, 5);
        const eta = 2 * car.d / (sqrt(relative * relative + 2 * gain * car.d) + relative);
        if (eta > 4)
            return;
        const at = this.advance(car, eta);
        if (at > 115)
            return;
        const room = 9 + min(15, 7 * car.speed / max(4, relative + gain * eta));
        const edge = this.corridor(input, at - room, at + room);
        let left = -edge, right = edge, until = at + room;
        for (const box of this.objects) {
            if (box.moving || abs(box.d - at) > room + 12)
                continue;
            if (box.side > 0)
                left = max(left, box.offset + box.width + 1.65);
            else
                right = min(right, box.offset - box.width - 1.65);
            until = box.d + box.length + 7;
        }
        const spaceLeft = min(right, car.offset - car.width - 1.75) - left;
        const spaceRight = right - max(left, car.offset + car.width + 1.75);
        const brakingGap = 9 + max(0, relative) ** 2 / (18 * input.grip);
        const changeTime = (car.d - 5) / max(3, relative);
        const alternate = car.side < 0 ? spaceRight : spaceLeft;
        const free = car.side < 0 ? spaceLeft : spaceRight;
        if (free < 0 && !this.hold) {
            // Для поздней смены стороны проверяем, достижима ли другая
            // полоса до пересечения габаритов при текущем сцеплении.
            const shift = max(0, car.width + 1.75 + car.side * (input.offset - car.offset));
            const required = .25 + sqrt(3 * shift / (10 * input.grip));
            const canWait = car.d > brakingGap;
            if (alternate >= 0 && (changeTime > required || (!canWait && changeTime > .95))) {
                car.side *= -1;
            }
            else if (canWait) {
                this.hold = until;
            }
        }
    }
    advance(o, t) {
        // Ускорение соперника достоверно лишь на коротком горизонте.
        return o.d + t * max(0, o.speed + .5 * min(t, 1) * clamp(o.acceleration, -10, 9));
    }
}
// Проекция на видимую дорогу и ориентир для скорости в конце прогноза.
class Preview {
    traffic = new Traffic();
    heading = vec(24);
    tx = vec(25);
    tz = vec(25);
    speed = vec(25);
    road = [];
    prepare(road) {
        this.road = road;
        for (let i = 0; i < 24; i++) {
            this.heading[i] = atan2(road[i + 1].x - road[i].x, road[i + 1].z - road[i].z);
        }
        for (let i = 24; i >= 0; i--) {
            const mid = this.heading[min(23, i)], prev = this.heading[max(0, i - 1)];
            const dir = prev + .5 * angle(mid - prev);
            this.tx[i] = sin(dir);
            this.tz[i] = cos(dir);
            const l = max(0, i - 3), r = min(23, i + 2);
            const k = abs(angle(this.heading[r] - this.heading[l])) / (5 * (r - l));
            // Срезать единичный пик кривизны проще, чем затяжной вираж.
            const a = max(0, i - 6), b = min(23, i + 5);
            const sustained = abs(angle(this.heading[b] - this.heading[a])) / (5 * (b - a));
            const tight = clamp((sustained - .014) * 70, 0, 1);
            const curve = sqrt(1 / max(.0001, k / (28 - 8 * tight), sustained / (21 - 5 * tight)));
            // Обратный проход по v² с запасом на торможение в повороте.
            const grip = min(road[i].grip, road[min(24, i + 1)].grip);
            const approach = i === 24 ? 51.5 : sqrt(this.speed[i + 1] ** 2 + 2 * 9.6 * grip * 5);
            // На мокром асфальте оставляем резерв для одновременного
            // торможения и поворота. На сухом профиль скорости прежний.
            const factor = grip < 1 ? .88 * sqrt(grip) : 1;
            this.speed[i] = min(51.5 * factor, curve * factor, approach);
        }
    }
    // Сцепление берём в середине прогнозируемого интервала.
    // Для производных сохраняем то же покрытие, что в прямом проходе.
    distance = 0;
    gripAt(distance) {
        return this.road[clamp(floor(distance / 5 + .5), 0, 24)].grip;
    }
    cost = 0;
    index = 0;
    g = vec(N);
    q = vec(N * N);
    deriv = false;
    // Локальное квадратичное приближение суммы квадратов ошибок.
    square(e, weight, i, a = 1, j = -1, b = 0, k = -1, c = 0) {
        this.cost += .5 * weight * e * e;
        if (!this.deriv)
            return;
        const g = this.g, q = this.q;
        g[i] += weight * e * a;
        q[i * N + i] += weight * a * a;
        if (j >= 0) {
            g[j] += weight * e * b;
            q[j * N + j] += weight * b * b;
            q[j * N + i] += weight * b * a;
            q[i * N + j] += weight * b * a;
            if (k >= 0) {
                g[k] += weight * e * c;
                q[k * N + k] += weight * c * c;
                q[i * N + k] += weight * a * c;
                q[k * N + i] += weight * a * c;
                q[j * N + k] += weight * b * c;
                q[k * N + j] += weight * b * c;
            }
        }
    }
    evaluate(s, h, last, deriv, time) {
        this.deriv = deriv;
        this.cost = 0;
        if (deriv) {
            this.g.fill(0);
            this.q.fill(0);
        }
        const x = s[0], z = s[1], yaw = s[2], u = s[3], v = s[4], w = s[5], delta = s[6];
        const road = this.road;
        // Соседние отрезки стыкуются по нормали к биссектрисе поворота.
        let i = this.index;
        const tx = this.tx, tz = this.tz;
        while (i < 23 && (x - road[i + 1].x) * tx[i + 1] + (z - road[i + 1].z) * tz[i + 1] > 0)
            i++;
        this.index = i;
        const dx = x - road[i].x, dz = z - road[i].z;
        const start = dx * tx[i] + dz * tz[i];
        const end = (road[i + 1].x - x) * tx[i + 1] + (road[i + 1].z - z) * tz[i + 1];
        const stretch = clamp(5 / max(2, start + end), .65, 1.5);
        const along = start * stretch, f = clamp(along * .2, 0, 1);
        this.distance = 5 * i + along;
        const sn = tx[i] + f * (tx[i + 1] - tx[i]), cs = tz[i] + f * (tz[i + 1] - tz[i]);
        const dir = atan2(sn, cs);
        const offset = (dx - f * (road[i + 1].x - road[i].x)) * cs - (dz - f * (road[i + 1].z - road[i].z)) * sn;
        const error = angle(yaw - dir) + atan2(v, u);
        // Два порога до поребрика. Внешний штраф быстро растёт,
        // чтобы не расходовать запас на ошибку прогноза сцепления.
        const width = min(road[i].halfWidth, road[i + 1].halfWidth);
        const constrained = this.traffic.objects.length > 0;
        const buffer = constrained ? min(3.15, 2.22 + max(0, width - 5.5) * .31) : 3.15;
        const safe = max(.25, width - buffer);
        const edge = offset - clamp(offset, -safe - .55, safe + .55);
        const over = offset - clamp(offset, -safe, safe);
        const target = this.speed[i] + f * (this.speed[i + 1] - this.speed[i]);
        this.square(offset, .018 * h + (last ? .10 : 0), 0, cs, 1, -sn);
        if (over)
            this.square(over, 26 * h + (last ? 6 : 0), 0, cs, 1, -sn);
        if (edge)
            this.square(edge, 110 * h + (last ? 12 : 0), 0, cs, 1, -sn);
        if (width < 8.5) {
            const bound = width - 1.4 - 2.29 * abs(sin(yaw - dir));
            const encroach = offset - clamp(offset, -bound, bound);
            if (encroach)
                this.square(encroach, 240 * h, 0, cs, 1, -sn);
        }
        // Сохраняем выбранную сторону на всём участке пересечения габаритов.
        // Мягкий вход в ограничение захватывает и зазор между узлами прогноза.
        for (const obj of this.traffic.objects) {
            const position = this.traffic.advance(obj, time);
            if (obj.moving && obj.d > 0 && this.traffic.hold > obj.d && position < this.traffic.hold + 2) {
                // До освобождения прохода остаёмся за машиной с запасом на торможение.
                const closing = max(0, u - obj.speed - obj.acceleration * time);
                const shortfall = this.distance + 9 + .32 * closing - position;
                if (shortfall > 0)
                    this.square(shortfall, 18 * h, 0, sn * stretch, 1, cs * stretch, 3, closing > 0 ? .32 : 0);
                continue;
            }
            const gap = abs(this.distance - position);
            const span = obj.length + 3.35 + (obj.moving ? 1.25 : 0);
            if (gap > span + 11)
                continue;
            const clearance = obj.side * (offset - obj.offset);
            const margin = obj.moving ? min(3.2, safe - obj.side * obj.offset)
                : obj.width + max(1.98, 1.53 + 2.29 * abs(sin(yaw - dir)));
            const taper = max(0, gap - span);
            const excess = margin - clearance - .047 * taper * taper;
            const weight = obj.moving ? 12 * clamp((obj.d + 6) / 4, 0, 1) / (1 + time ** 4) : 85;
            if (excess > 0)
                this.square(excess, weight * h, 0, -cs * obj.side, 1, sn * obj.side);
        }
        this.square(error, 4.5 * h + (last ? 32 : 0), 2, 1, 4, 1 / u, 3, -v / (u * u));
        this.square(v, .072 * h, 4);
        if (abs(v) > 2.35)
            this.square(v - clamp(v, -2.35, 2.35), (constrained ? 10 : 2) * h, 4);
        this.square(w, 1.1 * h, 5);
        this.square(delta, 19 * h, 6);
        if (u > target)
            this.square(u - target, .7 * h + (last ? .35 : 0), 3);
        // Считаем и продвижение по трассе, и скорость на выходе.
        const reward = .26 * h + (last ? 1.3 : 0);
        this.cost -= reward * u;
        if (deriv)
            this.g[3] -= reward;
        if (last) {
            this.cost -= .74 * (5 * i + along);
            if (deriv) {
                this.g[0] -= .74 * sn * stretch;
                this.g[1] -= .74 * cs * stretch;
            }
        }
        return this.cost;
    }
}
const steerCost = .39, pedalCost = .08, minPedal = -.84;
class Planner {
    road = new Preview();
    grip = vec(H);
    plan = array(H + 1, D);
    trial = array(H + 1, D);
    policy = array(H, 2 * (N + 1));
    g = array(H, N);
    q = array(H, N * N);
    jac = vec(D * N);
    temp = vec(D * N);
    grad = vec(D);
    matrix = vec(D * D);
    diff = vec(N);
    valueG = vec(N);
    valueQ = vec(N * N);
    regularization = .3;
    h = 1 / 6;
    constructor() {
        for (const s of this.plan)
            s[9] = 1;
    }
    // Прямой проход с обратной связью вокруг предыдущей траектории.
    rollout(path, scale, deriv) {
        const road = this.road, h = this.h;
        road.index = 0;
        road.distance = 0;
        let cost = 0;
        for (let i = 0; i < H; i++) {
            const s = path[i], next = path[i + 1];
            if (path !== this.plan) {
                const ref = this.plan[i], k = this.policy[i];
                let steer = ref[8] + scale * k[N], pedal = ref[9] + scale * k[2 * N + 1];
                for (let j = 0; j < N; j++) {
                    const e = s[j] - ref[j];
                    steer += e * k[j];
                    pedal += e * k[N + 1 + j];
                }
                s[8] = clamp(steer, -1, 1);
                s[9] = clamp(pedal, minPedal, 1);
            }
            const grip = road.gripAt(road.distance + .5 * h * s[3]);
            if (deriv)
                this.grip[i] = grip;
            predict(s, next, h, grip);
            cost += road.evaluate(next, h, i === H - 1, deriv, (i + 1) * h) + h * .5 * (steerCost * s[8] ** 2 + pedalCost * s[9] ** 2);
            if (deriv) {
                this.g[i].set(road.g);
                this.q[i].set(road.q);
            }
        }
        return cost;
    }
    // Один обратный проход iLQR. Линеаризуем динамику около плана,
    // затем на каждом интервале решаем задачу для двух ограниченных команд.
    backward() {
        const { jac, temp, grad, matrix, diff, valueG, valueQ, h } = this;
        valueG.fill(0);
        valueQ.fill(0);
        for (let t = H - 1; t >= 0; t--) {
            const s = this.plan[t], next = this.plan[t + 1];
            // Перенос и поворот известны аналитически. Остальные
            // производные динамики получаем конечными разностями.
            jac[0] = 1;
            jac[N + 1] = 1;
            jac[2 * N] = next[1] - s[1];
            jac[2 * N + 1] = s[0] - next[0];
            jac[2 * N + 2] = 1;
            for (let j = 3; j < D; j++) {
                const x = s[j];
                s[j] = x + eps[j];
                predict(s, diff, h, this.grip[t]);
                s[j] = x;
                for (let l = 0; l < N; l++)
                    jac[j * N + l] = (diff[l] - next[l]) / eps[j];
            }
            for (let i = 0; i < N; i++)
                valueG[i] += this.g[t][i];
            for (let i = 0; i < N * N; i++)
                valueQ[i] += this.q[t][i];
            for (let i = 0; i < D; i++) {
                let v = 0;
                for (let j = 0; j < N; j++) {
                    v += jac[i * N + j] * valueG[j];
                    let a = 0;
                    for (let l = 0; l < N; l++)
                        a += jac[i * N + l] * valueQ[l * N + j];
                    temp[i * N + j] = a;
                }
                grad[i] = v;
                for (let j = 0; j <= i; j++) {
                    let a = 0;
                    for (let l = 0; l < N; l++)
                        a += temp[i * N + l] * jac[j * N + l];
                    matrix[i * D + j] = matrix[j * D + i] = a;
                }
            }
            grad[8] += h * steerCost * s[8];
            grad[9] += h * pedalCost * s[9];
            // Последние две строки матрицы относятся к рулю и педали.
            matrix[88] += h * steerCost + this.regularization;
            matrix[99] += h * pedalCost + this.regularization;
            const a = matrix[88];
            const b = matrix[89];
            const c = matrix[99];
            const det = a * c - b * b;
            const lo = -1 - s[8], hi = 1 - s[8], low = minPedal - s[9], high = 1 - s[9];
            let p = (b * grad[9] - c * grad[8]) / det, r = (b * grad[8] - a * grad[9]) / det;
            let aa = -c / det, ab = b / det, cc = -a / det;
            if (p < lo || p > hi || r < low || r > high) {
                let best = Infinity;
                for (let edge = 0; edge < 4; edge++) {
                    let x = edge === 0 ? lo : hi, y = edge === 2 ? low : high;
                    if (edge < 2)
                        y = clamp(-(grad[9] + b * x) / c, low, high);
                    else
                        x = clamp(-(grad[8] + b * y) / a, lo, hi);
                    const val = (grad[8] + .5 * a * x + b * y) * x + (grad[9] + .5 * c * y) * y;
                    if (val < best) {
                        best = val;
                        p = x;
                        r = y;
                    }
                }
                aa = p > lo && p < hi ? -1 / a : 0;
                ab = 0;
                cc = r > low && r < high ? -1 / c : 0;
            }
            const k = this.policy[t];
            k[N] = p;
            k[2 * N + 1] = r;
            for (let i = 0; i < N; i++) {
                k[i] = aa * matrix[80 + i] + ab * matrix[90 + i];
                k[N + 1 + i] = ab * matrix[80 + i] + cc * matrix[90 + i];
            }
            for (let i = 0; i < N; i++) {
                valueG[i] = grad[i] + matrix[80 + i] * p + matrix[90 + i] * r;
                for (let j = 0; j < N; j++)
                    valueQ[i * N + j] = matrix[i * D + j] + matrix[80 + i] * k[j] + matrix[90 + i] * k[N + 1 + j];
            }
        }
    }
    solve(input, rack, load) {
        this.road.prepare(input.road);
        this.road.traffic.update(input, this.road.tx, this.road.tz);
        // Сдвигаем план на один такт и меняем длину интервалов
        // так, чтобы горизонт оставался в пределах обзора.
        const prevH = this.h;
        this.h = clamp(116 / (H * (input.speed + 2)), .102, .205);
        const controls = this.trial;
        for (let i = 0; i < H; i++) {
            const index = clamp(((i + .5) * this.h + input.dt) / prevH - .5, 0, H - 1);
            const j = floor(index), f = index - j;
            for (let k = 8; k < D; k++)
                controls[i][k] = (1 - f) * this.plan[j][k] + f * this.plan[min(j + 1, H - 1)][k];
        }
        this.trial = this.plan;
        this.plan = controls;
        this.plan[0].set([0, 0, 0, input.speed, input.lateralSpeed, input.yawRate, rack, load]);
        this.trial[0].set(this.plan[0]);
        for (let iter = 0; iter < 5; iter++) {
            const cost = this.rollout(this.plan, 0, true);
            this.backward();
            let accepted = false;
            for (let scale = 1; scale >= .125; scale *= .5) {
                const test = this.rollout(this.trial, scale, false);
                if (test < cost) {
                    const tmp = this.trial;
                    this.trial = this.plan;
                    this.plan = tmp;
                    this.regularization = clamp(this.regularization * (scale === 1 ? .6 : 1.15), .025, 10);
                    accepted = true;
                    break;
                }
            }
            if (!accepted)
                this.regularization = min(10, this.regularization * 4);
        }
        return this.plan[0];
    }
}
function createPilot() {
    let planner;
    let rack = 0, load = 0, prevSpeed = 0;
    return {
        drive(input) {
            const u = input.speed;
            // Восстанавливаем скрытые состояния по последней команде
            // и изменению продольной скорости с поправкой на вращение.
            if (u < 1) {
                rack = 0;
                load = 0;
            }
            else {
                const ax = (u - prevSpeed) / input.dt - input.lateralSpeed * input.yawRate;
                load += .30 * (ax - load);
            }
            prevSpeed = u;
            let steer, pedal;
            const alongside = input.nearby.some(o => o.kind === 'car' && abs(o.z) < 12);
            if (u < 10) {
                // На малой скорости у движка кинематическая модель.
                // Старый план при повторном разгоне уже не актуален.
                planner = undefined;
                const point = input.road[2];
                const lane = alongside ? clamp(input.offset, -4.5, 4.5) : 0;
                steer = clamp(.06 * (point.x + lane * cos(input.headingError)) / lock(u) - .18 * input.yawRate, -1, 1);
                pedal = 1;
            }
            else {
                planner ??= new Planner();
                const cmd = planner.solve(input, rack, clamp(load, -14, 11));
                steer = cmd[8];
                pedal = cmd[9];
                if (!Number.isFinite(steer) || !Number.isFinite(pedal)) {
                    planner = undefined;
                    const target = input.road[clamp(floor(u / 5), 2, 12)];
                    const heading = atan2(target.x, target.z);
                    steer = clamp(2 * heading - .4 * input.yawRate, -1, 1);
                    pedal = -.35;
                }
            }
            for (let j = 0; j < 4; j++) {
                const rate = (steer * lock(u) - rack) * (steer ? 7.4 : 10);
                rack += clamp(rate, -1.62, 1.62) / 120;
            }
            return { steer, throttle: max(pedal, 0), brake: max(-pedal, 0) };
        }
    };
}

return exports.createPilot;})();
// Gemini V3 d4087b73e91d18f258a118ab43a54ed16d5453dc6671f0e4dc69311d1467d2cf
export const geminiPilot=(()=>{const exports=Object.create(null);
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPilot = createPilot;
const MASS = 1410;
const INERTIA = 2270;
const WHEELBASE = 2.7;
const CG_A = 1.21;
const CG_B = 1.49;
const SUB_DT = 1 / 120;
const RATIOS = [0, 3.35, 2.24, 1.66, 1.31, 1.07, 0.89];
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
function hypot2(x, z) {
    return Math.sqrt(x * x + z * z);
}
function steeringLock(absSpeed) {
    return clamp(Math.atan(33 / (absSpeed * absSpeed + 56)) + 0.049, 0.055, 0.53);
}
function mengerCurvatureXY(ax, az, bx, bz, cx, cz) {
    const ux = bx - ax;
    const uz = bz - az;
    const vx = cx - bx;
    const vz = cz - bz;
    const wx = cx - ax;
    const wz = cz - az;
    const denom = hypot2(ux, uz) * hypot2(vx, vz) * hypot2(wx, wz);
    if (denom < 1e-6)
        return 0;
    return (2 * (uz * vx - ux * vz)) / denom;
}
/**
 * Solves a K x K symmetric positive-definite pentadiagonal system A * x = b in O(K) via LDL^T.
 */
function solvePentadiagonal(K, d0, d1, d2, b, out) {
    const D = new Float64Array(K);
    const e1 = new Float64Array(K);
    const e2 = new Float64Array(K);
    const y = new Float64Array(K);
    D[0] = Math.max(1e-9, d0[0]);
    if (K > 1) {
        e1[1] = d1[0] / D[0];
        D[1] = Math.max(1e-9, d0[1] - e1[1] * e1[1] * D[0]);
    }
    for (let i = 2; i < K; i++) {
        e2[i] = d2[i - 2] / D[i - 2];
        e1[i] = (d1[i - 1] - e2[i] * e1[i - 1] * D[i - 2]) / D[i - 1];
        D[i] = Math.max(1e-9, d0[i] - e1[i] * e1[i] * D[i - 1] - e2[i] * e2[i] * D[i - 2]);
    }
    y[0] = b[0];
    if (K > 1) {
        y[1] = b[1] - e1[1] * y[0];
    }
    for (let i = 2; i < K; i++) {
        y[i] = b[i] - e1[i] * y[i - 1] - e2[i] * y[i - 2];
    }
    for (let i = 0; i < K; i++) {
        y[i] /= D[i];
    }
    out[K - 1] = y[K - 1];
    if (K > 1) {
        out[K - 2] = y[K - 2] - e1[K - 1] * out[K - 1];
    }
    for (let i = K - 3; i >= 0; i--) {
        out[i] = y[i] - e1[i + 1] * out[i + 1] - e2[i + 2] * out[i + 2];
    }
}
/**
 * Checks if steady-state cornering at speed u on curvature k >= 0 with surface grip
 * satisfies XR-01's tire forces, aero load, yaw-rate limiter, and steering lock.
 */
function canCornerAtSpeed(u, k, grip, safety) {
    if (k < 1e-5)
        return true;
    const mu = 1.32 * grip;
    const aLat = u * u * k;
    // 1. Electronic yaw-rate limiter in motion.mjs: |w| <= 1.2 * mu * 9.81 / speed
    if (u > 5 && aLat > 1.2 * mu * 9.81 * safety)
        return false;
    // 2. Normal loads with bridge crest-unweighting reserve
    const weight = MASS * 9.81 * 0.96;
    const down = 0.80 * 0.93 * u * u;
    const front = (weight * CG_B) / WHEELBASE + 0.43 * down;
    const rear = (weight * CG_A) / WHEELBASE + 0.57 * down;
    const fb = mu * front;
    const rb = mu * rear;
    const fyRReq = ((MASS * CG_A) / WHEELBASE) * aLat;
    const fyFReq = ((MASS * CG_B) / WHEELBASE) * aLat;
    const maxTireRatio = 0.92 * safety;
    const rR = fyRReq / rb;
    const rF = fyFReq / fb;
    if (rR >= maxTireRatio || rF >= maxTireRatio)
        return false;
    // 3. Steering lock requirement including nonlinear tanh slip angles
    const af = (0.5 * Math.log((1 + rF) / (1 - rF))) / 10.5;
    const ar = (0.5 * Math.log((1 + rR) / (1 - rR))) / 12.1;
    const dyn = clamp((u - 2.6) / 4, 0, 1);
    const deltaDyn = af + Math.atan(WHEELBASE * k - Math.tan(ar));
    const deltaKin = Math.atan(WHEELBASE * k);
    const deltaReq = Math.abs(deltaKin + (deltaDyn - deltaKin) * dyn);
    const lock = steeringLock(u);
    return deltaReq <= lock * (0.92 * safety + 0.02);
}
function maxCornerSpeed(absK, grip, safety) {
    if (absK < 1e-4)
        return 79;
    let lo = 3.5;
    let hi = 79.0;
    if (!canCornerAtSpeed(lo, absK, grip, safety))
        return lo;
    for (let iter = 0; iter < 13; iter++) {
        const mid = 0.5 * (lo + hi);
        if (canCornerAtSpeed(mid, absK, grip, safety)) {
            lo = mid;
        }
        else {
            hi = mid;
        }
    }
    return lo;
}
/**
 * Self-consistent rear-axle-stable braking deceleration along racing line curvature absK.
 */
function maxStableBrakingDecel(v, absK, grip) {
    const aLat = v * v * absK;
    const aCoast = (1126 + 0.448 * v * v) / MASS;
    if (aLat < 1.8) {
        return 12.5 * grip + 0.00065 * v * v;
    }
    let estDecel = 9.0 * grip;
    for (let pass = 0; pass < 2; pass++) {
        const transfer = clamp((MASS * 0.48 * estDecel) / WHEELBASE, 0, 2850);
        const rearLoad = Math.max(3100, (MASS * 9.81 * CG_A) / WHEELBASE - transfer + 0.57 * 0.93 * v * v);
        const rb = 1.32 * grip * rearLoad;
        const fyRReq = ((MASS * CG_A) / WHEELBASE) * aLat;
        const maxTotalR = 0.895 * rb;
        if (fyRReq >= maxTotalR) {
            estDecel = Math.max(1.2 * grip, aCoast * 0.9);
            break;
        }
        const xrAvail = Math.sqrt(maxTotalR * maxTotalR - fyRReq * fyRReq);
        const bSafe = clamp(xrAvail / (0.385 * MASS * 14.8), 0, 1);
        const frontLoad = (MASS * 9.81 * CG_B) / WHEELBASE + transfer + 0.43 * 0.93 * v * v;
        const fb = 1.32 * grip * frontLoad;
        const fyFReq = ((MASS * CG_B) / WHEELBASE) * aLat;
        const xfCap = fyFReq < 0.91 * fb ? Math.sqrt((0.91 * fb) * (0.91 * fb) - fyFReq * fyFReq) : 0.2 * fb;
        const xf = Math.min(bSafe * 0.615 * MASS * 14.8, xfCap);
        const xr = Math.min(bSafe * 0.385 * MASS * 14.8, xrAvail);
        estDecel = (xf + xr) / MASS + aCoast;
    }
    return Math.max(1.2 * grip, estDecel * 0.90 - 0.55);
}
/**
 * Exact inverse steady-state dynamic bicycle steering angle delta for XR-01.
 */
function feedforwardDelta(u, signedK, grip, axFiltered) {
    const k = Math.abs(signedK);
    if (k < 1e-6)
        return 0;
    const sign = signedK >= 0 ? 1 : -1;
    const absU = Math.max(0, u);
    const mu = 1.32 * grip;
    const aLat = absU * absU * k;
    const transfer = clamp((MASS * 0.48 * axFiltered) / WHEELBASE, -2850, 2600);
    const down = 0.93 * absU * absU;
    const front = Math.max(2500, (MASS * 9.81 * CG_B) / WHEELBASE - transfer + 0.43 * down);
    const rear = Math.max(2200, (MASS * 9.81 * CG_A) / WHEELBASE + transfer + 0.57 * down);
    const fb = mu * front;
    const rb = mu * rear;
    const rR = clamp((((MASS * CG_A) / WHEELBASE) * aLat) / rb, 0, 0.965);
    const rF = clamp((((MASS * CG_B) / WHEELBASE) * aLat) / fb, 0, 0.965);
    const af = (0.5 * Math.log((1 + rF) / (1 - rF))) / 10.5;
    const ar = (0.5 * Math.log((1 + rR) / (1 - rR))) / 12.1;
    const dyn = clamp((absU - 2.6) / 4, 0, 1);
    const deltaDyn = af + Math.atan(WHEELBASE * k - Math.tan(ar));
    const deltaKin = Math.atan(WHEELBASE * k);
    return sign * (deltaKin + (deltaDyn - deltaKin) * dyn);
}
function estimateMaxThrust(absSpeed, gear) {
    const ratio = RATIOS[gear] || 3.35;
    const rpm = clamp((absSpeed / 0.337) * 3.64 * ratio * 9.5493, 1800, 8000);
    const torque = clamp(414 + 101 * Math.sin((rpm - 2450) * 0.00057), 300, 515);
    return (torque * ratio * 3.64 * 0.91) / 0.337;
}
/**
 * Projects a Nearby object onto the visible road centerline to recover exact road-Frenet
 * coordinates (ahead, lat), road-aligned half-dimensions (halfW, halfL), and forward speed.
 */
function localizeObstacle(obj, road, tx, tz, nx, nz, carSpeed, carLatSpeed) {
    const n = road.length;
    let bestDist2 = Infinity;
    let bestSeg = 0;
    let bestU = 0;
    for (let i = 0; i < n - 1; i++) {
        const vx = road[i + 1].x - road[i].x;
        const vz = road[i + 1].z - road[i].z;
        const len2 = Math.max(1e-6, vx * vx + vz * vz);
        let u = ((obj.x - road[i].x) * vx + (obj.z - road[i].z) * vz) / len2;
        if (i > 0 || u >= 0) {
            u = clamp(u, i === 0 ? -3.5 : 0, 1);
        }
        else {
            u = clamp(u, -3.5, 1);
        }
        const px = road[i].x + vx * u;
        const pz = road[i].z + vz * u;
        const dx = obj.x - px;
        const dz = obj.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDist2) {
            bestDist2 = d2;
            bestSeg = i;
            bestU = u;
        }
    }
    const segSpan = road[bestSeg + 1].ahead - road[bestSeg].ahead;
    const ahead = road[bestSeg].ahead + bestU * segSpan;
    const tBlend = clamp(bestU, 0, 1);
    let rtx = tx[bestSeg] + (tx[bestSeg + 1] - tx[bestSeg]) * tBlend;
    let rtz = tz[bestSeg] + (tz[bestSeg + 1] - tz[bestSeg]) * tBlend;
    const tNorm = Math.max(1e-5, hypot2(rtx, rtz));
    rtx /= tNorm;
    rtz /= tNorm;
    const rnx = rtz;
    const rnz = -rtx;
    const refX = road[bestSeg].x + (road[bestSeg + 1].x - road[bestSeg].x) * bestU;
    const refZ = road[bestSeg].z + (road[bestSeg + 1].z - road[bestSeg].z) * bestU;
    const lat = (obj.x - refX) * rnx + (obj.z - refZ) * rnz;
    // Recover true road-aligned (halfW, halfL) from car-axis AABB (obj.halfWidth, obj.halfLength).
    let halfW = obj.halfWidth;
    let halfL = obj.halfLength;
    if (obj.kind === 'car') {
        // Traffic car dimensions in sim.mjs are fixed (w = 1.04, l = 2.31).
        halfW = 1.06;
        halfL = 2.34;
    }
    else {
        const c = Math.abs(rtz);
        const s = Math.abs(rtx);
        const det = c * c - s * s;
        if (Math.abs(det) > 0.28) {
            const rw = (obj.halfWidth * c - obj.halfLength * s) / det;
            const rl = (obj.halfLength * c - obj.halfWidth * s) / det;
            if (rw > 0.3 && rl > 0.3) {
                halfW = clamp(rw, 0.35, obj.halfWidth);
                halfL = clamp(rl, 0.35, obj.halfLength);
            }
        }
        else {
            // Near 45 degrees, c ~ s ~ 0.707; sum w + l = (hw + hl) / (c + s).
            const sumWL = (obj.halfWidth + obj.halfLength) / Math.max(1.0, c + s);
            halfW = clamp(0.5 * sumWL, 0.4, obj.halfWidth);
            halfL = clamp(0.5 * sumWL, 0.4, obj.halfLength);
        }
    }
    let roadSpeed = 0;
    if (obj.kind === 'car') {
        const vgx = obj.vx + carLatSpeed;
        const vgz = obj.vz + carSpeed;
        roadSpeed = Math.max(0, vgx * rtx + vgz * rtz);
    }
    return { kind: obj.kind, ahead, lat, halfW, halfL, roadSpeed };
}
function createPilot() {
    let initialized = false;
    let prevSpeed = 0;
    let estSteer = 0;
    let estGear = 1;
    let estShift = 0;
    let estAx = 0;
    let lastCmd = { steer: 0, throttle: 0, brake: 0 };
    let lastCarSpeed = -1;
    let carAccelEst = 0;
    let lastOvertakeSide = 0; // -1: left, +1: right, 0: none
    let stuckTime = 0;
    let reverseTimer = 0;
    return {
        drive(input) {
            const road = input.road;
            const n = road.length;
            if (n < 3) {
                return { steer: 0, throttle: 0.4, brake: 0 };
            }
            const speed = input.speed;
            const absSpeed = Math.abs(speed);
            if (!initialized ||
                (absSpeed < 1e-4 && prevSpeed > 1.5 && Math.abs(input.offset) < 0.05)) {
                initialized = true;
                estSteer = 0;
                estGear = 1;
                estShift = 0;
                estAx = 0;
                lastCarSpeed = -1;
                carAccelEst = 0;
                lastOvertakeSide = 0;
                stuckTime = 0;
                reverseTimer = 0;
            }
            else {
                const rawAcc = clamp((speed - prevSpeed) / Math.max(input.dt, 1 / 60), -25, 18);
                for (let sub = 0; sub < 4; sub++) {
                    const lock = steeringLock(absSpeed);
                    const desired = clamp(lastCmd.steer, -1, 1) * lock;
                    const rateGain = lastCmd.steer !== 0 ? 7.4 : 10;
                    estSteer += clamp((desired - estSteer) * rateGain * SUB_DT, -1.62 * SUB_DT, 1.62 * SUB_DT);
                    const ratio = RATIOS[estGear] || 3.2;
                    const rpm = (absSpeed / 0.337) * 3.64 * ratio * 9.5493;
                    estShift = Math.max(0, estShift - SUB_DT);
                    if (estGear > 0 && estShift <= 0) {
                        if (rpm > 7740 && estGear < 6) {
                            estGear++;
                            estShift = 0.115;
                        }
                        else if (rpm < 3650 && estGear > 1) {
                            estGear--;
                            estShift = 0.105;
                        }
                    }
                    estAx += (rawAcc - estAx) * 0.085;
                }
            }
            prevSpeed = speed;
            // Emergency unstuck state machine.
            if (reverseTimer > 0) {
                reverseTimer -= input.dt;
                if (reverseTimer <= 0.15 && speed < -0.45) {
                    const cmd = { steer: 0, throttle: 0.8, brake: 0 };
                    lastCmd = cmd;
                    return cmd;
                }
                if (reverseTimer <= 0.05) {
                    const cmd = { steer: 0, throttle: 0.5, brake: 0 };
                    lastCmd = cmd;
                    return cmd;
                }
                const steerOut = clamp(input.offset > 0 ? 0.85 : -0.85, -1, 1);
                const cmd = { steer: steerOut, throttle: 0, brake: 0.8 };
                lastCmd = cmd;
                return cmd;
            }
            if (speed < 0.55 && stuckTime > 1.35) {
                stuckTime = 0;
                reverseTimer = 1.15;
                const steerOut = clamp(input.offset > 0 ? 0.85 : -0.85, -1, 1);
                const cmd = { steer: steerOut, throttle: 0, brake: 1 };
                lastCmd = cmd;
                return cmd;
            }
            // 1. Centerline geometry + 8 virtual continuation nodes (+40 m beyond 120 m).
            const ext = 8;
            const mTotal = n + ext;
            const cx = new Float64Array(mTotal);
            const cz = new Float64Array(mTotal);
            const tx = new Float64Array(mTotal);
            const tz = new Float64Array(mTotal);
            const nx = new Float64Array(mTotal);
            const nz = new Float64Array(mTotal);
            const halfW = new Float64Array(mTotal);
            for (let i = 0; i < n; i++) {
                cx[i] = road[i].x;
                cz[i] = road[i].z;
                halfW[i] = road[i].halfWidth;
            }
            tx[0] = -Math.sin(input.headingError);
            tz[0] = Math.cos(input.headingError);
            nx[0] = tz[0];
            nz[0] = -tx[0];
            for (let i = 1; i < n - 1; i++) {
                const dx = cx[i + 1] - cx[i - 1];
                const dz = cz[i + 1] - cz[i - 1];
                const len = Math.max(1e-5, hypot2(dx, dz));
                tx[i] = dx / len;
                tz[i] = dz / len;
                nx[i] = tz[i];
                nz[i] = -tx[i];
            }
            {
                const dx = cx[n - 1] - cx[n - 2];
                const dz = cz[n - 1] - cz[n - 2];
                const len = Math.max(1e-5, hypot2(dx, dz));
                tx[n - 1] = dx / len;
                tz[n - 1] = dz / len;
                nx[n - 1] = tz[n - 1];
                nz[n - 1] = -tx[n - 1];
            }
            const kCenter = new Float64Array(n);
            for (let i = 1; i < n - 1; i++) {
                kCenter[i] = mengerCurvatureXY(cx[i - 1], cz[i - 1], cx[i], cz[i], cx[i + 1], cz[i + 1]);
            }
            kCenter[0] = kCenter[1];
            kCenter[n - 1] = kCenter[n - 2];
            let virtHeading = Math.atan2(tx[n - 1], tz[n - 1]);
            let virtK = 0.5 * (kCenter[n - 2] + (n >= 4 ? kCenter[n - 3] : kCenter[n - 2]));
            for (let e = 0; e < ext; e++) {
                const idx = n + e;
                virtK *= 0.76;
                const midHeading = virtHeading + 0.5 * virtK * 5.0;
                virtHeading += virtK * 5.0;
                cx[idx] = cx[idx - 1] + 5.0 * Math.sin(midHeading);
                cz[idx] = cz[idx - 1] + 5.0 * Math.cos(midHeading);
                tx[idx] = Math.sin(virtHeading);
                tz[idx] = Math.cos(virtHeading);
                nx[idx] = tz[idx];
                nz[idx] = -tx[idx];
                halfW[idx] = road[n - 1].halfWidth;
            }
            // 2. Localize all nearby barriers and traffic car in road-Frenet coordinates!
            const barriers = [];
            let trafficCar = null;
            for (let m = 0; m < input.nearby.length; m++) {
                const loc = localizeObstacle(input.nearby[m], road, tx, tz, nx, nz, speed, input.lateralSpeed);
                if (loc.kind === 'barrier') {
                    if (loc.ahead > -5.5)
                        barriers.push(loc);
                }
                else {
                    trafficCar = loc;
                }
            }
            if (trafficCar !== null) {
                if (lastCarSpeed >= 0) {
                    const rawCarAcc = clamp((trafficCar.roadSpeed - lastCarSpeed) / Math.max(input.dt, 1 / 60), -6, 6);
                    carAccelEst = carAccelEst * 0.7 + rawCarAcc * 0.3;
                }
                lastCarSpeed = trafficCar.roadSpeed;
            }
            else {
                lastCarSpeed = -1;
                carAccelEst = 0;
                lastOvertakeSide = 0;
            }
            // Base clean-asphalt corridor [lo, hi] + wider passable bound [hardLo, hardHi] when dodging obstacles.
            const lo = new Float64Array(mTotal);
            const hi = new Float64Array(mTotal);
            const hardLo = new Float64Array(mTotal);
            const hardHi = new Float64Array(mTotal);
            const hasObstacle = new Uint8Array(mTotal);
            const off = new Float64Array(mTotal);
            const exactOff0 = -(cx[0] * nx[0] + cz[0] * nz[0]);
            off[0] = exactOff0;
            lo[0] = exactOff0;
            hi[0] = exactOff0;
            hardLo[0] = exactOff0;
            hardHi[0] = exactOff0;
            for (let i = 1; i < mTotal; i++) {
                let freeMax = Math.max(0.0, Math.min(5.25, halfW[i] - 2.05));
                let hardMax = Math.max(0.0, Math.min(6.40, halfW[i] - 1.48));
                if (i >= mTotal - 2) {
                    freeMax = 0;
                    hardMax = 0;
                }
                else if (i >= n + 2) {
                    const scale = (mTotal - 2 - i) / (ext - 2);
                    freeMax *= scale;
                    hardMax *= scale;
                }
                lo[i] = -freeMax;
                hi[i] = freeMax;
                hardLo[i] = -hardMax;
                hardHi[i] = hardMax;
            }
            // Carve stationary barriers with per-barrier side commitment!
            const hasApexBarrier = new Uint8Array(mTotal);
            for (let b = 0; b < barriers.length; b++) {
                const bar = barriers[b];
                const longSpan = bar.halfL + 2.30 + 5.5;
                const clearLat = bar.halfW + 1.05 + 0.58;
                let minLeftGap = Infinity;
                let minRightGap = Infinity;
                for (let i = 1; i < n; i++) {
                    if (Math.abs(road[i].ahead - bar.ahead) <= longSpan) {
                        const lg = (bar.lat - clearLat) - hardLo[i];
                        const rg = hardHi[i] - (bar.lat + clearLat);
                        if (lg < minLeftGap)
                            minLeftGap = lg;
                        if (rg < minRightGap)
                            minRightGap = rg;
                    }
                }
                if (minLeftGap === Infinity && minRightGap === Infinity)
                    continue;
                const closeBias = bar.ahead < 18 ? (input.offset < bar.lat ? 0.35 : -0.35) : 0;
                const passLeft = minLeftGap + closeBias >= minRightGap;
                for (let i = 1; i < n; i++) {
                    const dLong = Math.abs(road[i].ahead - bar.ahead);
                    if (dLong <= longSpan) {
                        hasObstacle[i] = 1;
                        // Inside-apex barrier (kCenter and bar.lat share the same sign) forces an outside line!
                        if (kCenter[i] * bar.lat > 0.002) {
                            hasApexBarrier[i] = 1;
                        }
                        if (passLeft) {
                            const boundHi = bar.lat - clearLat;
                            hardHi[i] = Math.min(hardHi[i], boundHi);
                            hi[i] = Math.min(hardHi[i], Math.max(hi[i], boundHi));
                            lo[i] = Math.min(lo[i], hardLo[i]);
                        }
                        else {
                            const boundLo = bar.lat + clearLat;
                            hardLo[i] = Math.max(hardLo[i], boundLo);
                            lo[i] = Math.max(hardLo[i], Math.min(lo[i], boundLo));
                            hi[i] = Math.max(hi[i], hardHi[i]);
                        }
                    }
                }
            }
            // Preliminary baseline cornering speeds along centerline to estimate realistic arrival times tArr[i] for overtaking!
            const estSpeedAt = new Float64Array(n);
            estSpeedAt[0] = Math.max(6.0, speed);
            for (let i = 1; i < n; i++) {
                const kc = Math.abs(kCenter[i]);
                const vc = maxCornerSpeed(kc * 0.85, road[i].grip, 0.94);
                estSpeedAt[i] = Math.min(vc, Math.sqrt(estSpeedAt[i - 1] * estSpeedAt[i - 1] + 2 * 4.0 * 5.0));
            }
            // Smart Overtaking Planner ("выбирай момент обгона"): OVERTAKE_LEFT vs OVERTAKE_RIGHT vs FOLLOW_WAIT!
            let followHoldMaxSpeed = Infinity;
            let followHoldDist = Infinity;
            if (trafficCar !== null && trafficCar.ahead > -5.2) {
                const tc = trafficCar;
                const clearCarLat = tc.halfW + 1.05 + 0.64; // ~2.75 m center-to-center lateral clearance
                const longOverlap = tc.halfL + 2.30 + 5.2; // ~9.8 m longitudinal safety envelope
                const overlapMask = new Uint8Array(n);
                let anyOverlap = false;
                let tCum = 0;
                for (let i = 1; i < n; i++) {
                    const ds = road[i].ahead - road[i - 1].ahead;
                    const vAvg = Math.max(6.0, 0.5 * (estSpeedAt[i - 1] + estSpeedAt[i]));
                    tCum += ds / vAvg;
                    const dtPred = Math.min(tCum, 3.5);
                    const carPredAhead = tc.ahead + tc.roadSpeed * tCum + 0.5 * carAccelEst * dtPred * dtPred;
                    // Also protect immediate physical overlap when already close (`tc.ahead < 10 m`).
                    const nearOverlap = tc.ahead < 10.5 && road[i].ahead <= Math.max(12.0, tc.ahead + 8.5);
                    if (Math.abs(road[i].ahead - carPredAhead) <= longOverlap || nearOverlap) {
                        overlapMask[i] = 1;
                        anyOverlap = true;
                    }
                }
                if (anyOverlap) {
                    let minLeftGap = Infinity;
                    let minRightGap = Infinity;
                    let minOverlapGrip = 1.0;
                    let maxOverlapK = 0;
                    for (let i = 1; i < n; i++) {
                        if (!overlapMask[i])
                            continue;
                        const lg = (tc.lat - clearCarLat) - hardLo[i];
                        const rg = hardHi[i] - (tc.lat + clearCarLat);
                        if (lg < minLeftGap)
                            minLeftGap = lg;
                        if (rg < minRightGap)
                            minRightGap = rg;
                        if (road[i].grip < minOverlapGrip)
                            minOverlapGrip = road[i].grip;
                        if (Math.abs(kCenter[i]) > maxOverlapK)
                            maxOverlapK = Math.abs(kCenter[i]);
                    }
                    const alreadyAlongside = tc.ahead < 5.4 && tc.ahead > -5.0;
                    // Require wider passing margin if trying to overtake inside a sharp or wet corner.
                    const isSharpWetCurve = minOverlapGrip < 0.85 && maxOverlapK > 0.014;
                    const minSafeGap = isSharpWetCurve ? 1.05 : maxOverlapK > 0.018 ? 0.85 : 0.48;
                    if (alreadyAlongside) {
                        // Committed alongside: stay strictly on our current lateral side of the traffic car!
                        const side = Math.abs(input.offset - tc.lat) > 0.25
                            ? input.offset < tc.lat
                                ? -1
                                : 1
                            : lastOvertakeSide !== 0
                                ? lastOvertakeSide
                                : minLeftGap >= minRightGap
                                    ? -1
                                    : 1;
                        lastOvertakeSide = side;
                        for (let i = 1; i < n; i++) {
                            if (!overlapMask[i])
                                continue;
                            hasObstacle[i] = 1;
                            if (side < 0) {
                                const bHi = tc.lat - clearCarLat;
                                hardHi[i] = Math.min(hardHi[i], bHi);
                                hi[i] = Math.min(hardHi[i], bHi);
                                lo[i] = Math.min(lo[i], hardLo[i]);
                            }
                            else {
                                const bLo = tc.lat + clearCarLat;
                                hardLo[i] = Math.max(hardLo[i], bLo);
                                lo[i] = Math.max(hardLo[i], bLo);
                                hi[i] = Math.max(hi[i], hardHi[i]);
                            }
                        }
                    }
                    else {
                        // Not yet alongside: evaluate whether a clean overtake gap exists or if we should wait behind!
                        const leftBias = lastOvertakeSide === -1 ? 0.4 : 0;
                        const rightBias = lastOvertakeSide === 1 ? 0.4 : 0;
                        const bestSide = minLeftGap + leftBias >= minRightGap + rightBias ? -1 : 1;
                        const chosenGap = bestSide < 0 ? minLeftGap : minRightGap;
                        if (chosenGap >= minSafeGap) {
                            // Overtake window is safe and open!
                            lastOvertakeSide = bestSide;
                            for (let i = 1; i < n; i++) {
                                if (!overlapMask[i])
                                    continue;
                                hasObstacle[i] = 1;
                                if (bestSide < 0) {
                                    const bHi = tc.lat - clearCarLat;
                                    hardHi[i] = Math.min(hardHi[i], bHi);
                                    hi[i] = Math.min(hardHi[i], bHi);
                                    lo[i] = Math.min(lo[i], hardLo[i]);
                                }
                                else {
                                    const bLo = tc.lat + clearCarLat;
                                    hardLo[i] = Math.max(hardLo[i], bLo);
                                    lo[i] = Math.max(hardLo[i], bLo);
                                    hi[i] = Math.max(hi[i], hardHi[i]);
                                }
                            }
                        }
                        else {
                            // Bottleneck ahead (narrowing / barrier + car / tight wet apex): hold & follow safely until clear!
                            followHoldDist = Math.max(0, tc.ahead - 11.5);
                            followHoldMaxSpeed = Math.max(3.5, tc.roadSpeed + Math.min(0, carAccelEst * 0.5) - 0.8);
                        }
                    }
                }
            }
            for (let i = 1; i < mTotal; i++) {
                if (lo[i] > hi[i]) {
                    const mid = clamp(0.5 * (lo[i] + hi[i]), hardLo[i], hardHi[i]);
                    lo[i] = mid;
                    hi[i] = mid;
                }
            }
            // 3. Exact Pentadiagonal Active-Set Minimum-Curvature Racing Line Solver.
            const K = mTotal - 3;
            const baseD0 = new Float64Array(K);
            const baseD1 = new Float64Array(K);
            const baseD2 = new Float64Array(K);
            const baseRhs = new Float64Array(K);
            let pm1x = 0;
            let pm1z = -5;
            let w0 = 0.15;
            if (speed > 2.0) {
                const vm = hypot2(input.lateralSpeed, speed);
                pm1x = (-5 * input.lateralSpeed) / vm;
                pm1z = (-5 * speed) / vm;
                w0 = 0.40;
            }
            const alpha = 0.008;
            const reg = 0.0004;
            for (let u = 0; u < K; u++) {
                baseD0[u] = reg;
            }
            const addTerm = (idxA, coeffA, idxB, coeffB, weight) => {
                if (idxA < 1 || idxA > K || idxB < 1 || idxB > K)
                    return;
                if (idxA > idxB)
                    return;
                const u = idxA - 1;
                const v = idxB - 1;
                const dot = nx[idxA] * nx[idxB] + nz[idxA] * nz[idxB];
                const val = weight * coeffA * coeffB * dot;
                if (v === u)
                    baseD0[u] += val;
                else if (v === u + 1)
                    baseD1[u] += val;
                else if (v === u + 2)
                    baseD2[u] += val;
            };
            for (let j = 0; j <= mTotal - 2; j++) {
                const w = j === 0 ? w0 : 1.0;
                const pPrevX = j === 0 ? pm1x : j === 1 ? cx[0] + off[0] * nx[0] : cx[j - 1];
                const pPrevZ = j === 0 ? pm1z : j === 1 ? cz[0] + off[0] * nz[0] : cz[j - 1];
                const pCurX = j === 0 ? cx[0] + off[0] * nx[0] : cx[j];
                const pCurZ = j === 0 ? cz[0] + off[0] * nz[0] : cz[j];
                const pNextX = cx[j + 1];
                const pNextZ = cz[j + 1];
                const rx0 = pPrevX - 2 * pCurX + pNextX;
                const rz0 = pPrevZ - 2 * pCurZ + pNextZ;
                const idxs = [j - 1, j, j + 1];
                const coeffs = [1, -2, 1];
                for (let a = 0; a < 3; a++) {
                    const ia = idxs[a];
                    if (ia >= 1 && ia <= K) {
                        baseRhs[ia - 1] -= w * coeffs[a] * (rx0 * nx[ia] + rz0 * nz[ia]);
                    }
                    for (let b = a; b < 3; b++) {
                        addTerm(ia, coeffs[a], idxs[b], coeffs[b], w);
                    }
                }
            }
            for (let j = 0; j <= mTotal - 2; j++) {
                const pCurX = j === 0 ? cx[0] + off[0] * nx[0] : cx[j];
                const pCurZ = j === 0 ? cz[0] + off[0] * nz[0] : cz[j];
                const dx0 = cx[j + 1] - pCurX;
                const dz0 = cz[j + 1] - pCurZ;
                const idxs = [j, j + 1];
                const coeffs = [-1, 1];
                for (let a = 0; a < 2; a++) {
                    const ia = idxs[a];
                    if (ia >= 1 && ia <= K) {
                        baseRhs[ia - 1] -= alpha * coeffs[a] * (dx0 * nx[ia] + dz0 * nz[ia]);
                    }
                    for (let b = a; b < 2; b++) {
                        addTerm(ia, coeffs[a], idxs[b], coeffs[b], alpha);
                    }
                }
            }
            const workD0 = new Float64Array(K);
            const workRhs = new Float64Array(K);
            const sol = new Float64Array(K);
            const activeSide = new Int8Array(K);
            for (let pass = 0; pass < 6; pass++) {
                for (let u = 0; u < K; u++) {
                    workD0[u] = baseD0[u];
                    workRhs[u] = baseRhs[u];
                    if (activeSide[u] < 0) {
                        workD0[u] += 2500;
                        workRhs[u] += 2500 * lo[u + 1];
                    }
                    else if (activeSide[u] > 0) {
                        workD0[u] += 2500;
                        workRhs[u] += 2500 * hi[u + 1];
                    }
                }
                solvePentadiagonal(K, workD0, baseD1, baseD2, workRhs, sol);
                let changed = false;
                for (let u = 0; u < K; u++) {
                    const idx = u + 1;
                    if (sol[u] < lo[idx] - 1e-3) {
                        if (activeSide[u] !== -1) {
                            activeSide[u] = -1;
                            changed = true;
                        }
                    }
                    else if (sol[u] > hi[idx] + 1e-3) {
                        if (activeSide[u] !== 1) {
                            activeSide[u] = 1;
                            changed = true;
                        }
                    }
                    else if (activeSide[u] !== 0) {
                        const forceOut = activeSide[u] < 0 ? lo[idx] - sol[u] : sol[u] - hi[idx];
                        if (forceOut < -1e-5) {
                            activeSide[u] = 0;
                            changed = true;
                        }
                    }
                }
                if (!changed && pass > 0)
                    break;
            }
            for (let u = 0; u < K; u++) {
                off[u + 1] = clamp(sol[u], lo[u + 1], hi[u + 1]);
            }
            off[mTotal - 2] = 0;
            off[mTotal - 1] = 0;
            const px = new Float64Array(mTotal);
            const pz = new Float64Array(mTotal);
            for (let i = 0; i < mTotal; i++) {
                px[i] = cx[i] + off[i] * nx[i];
                pz[i] = cz[i] + off[i] * nz[i];
            }
            // 4. Racing-line curvature and arc length over visible samples 0..n-1.
            const kPath = new Float64Array(n);
            const sPath = new Float64Array(n);
            sPath[0] = 0;
            for (let i = 1; i < n; i++) {
                sPath[i] = sPath[i - 1] + hypot2(px[i] - px[i - 1], pz[i] - pz[i - 1]);
            }
            for (let i = 1; i < n; i++) {
                kPath[i] = mengerCurvatureXY(px[i - 1], pz[i - 1], px[i], pz[i], px[i + 1], pz[i + 1]);
            }
            kPath[0] = mengerCurvatureXY(pm1x, pm1z, px[0], pz[0], px[1], pz[1]);
            // 5. Cornering speed limits (with 30 m S-bend reversal awareness & constricted-corridor safety)
            // + follow-hold constraint + rear-axle-stable backward braking envelope.
            const vCorner = new Float64Array(n);
            const vLimit = new Float64Array(n);
            const baseCornerSafety = 0.938;
            for (let i = 0; i < n; i++) {
                let hasUpcomingObstacle = hasObstacle[i] === 1;
                for (let j = i + 1; j <= Math.min(n - 1, i + 5); j++) {
                    if (hasObstacle[j] === 1) {
                        hasUpcomingObstacle = true;
                        break;
                    }
                }
                let dkGrow = 0;
                if (i > 0 && i + 1 < n) {
                    const span1 = Math.max(2.0, sPath[i + 1] - sPath[i - 1]);
                    const kPrev = kPath[i - 1];
                    const kNext = kPath[i + 1];
                    if (hasUpcomingObstacle || kPrev * kNext < 0) {
                        dkGrow = Math.abs(kNext - kPrev) / span1;
                        if (i >= 2 && i + 2 < n) {
                            const span2 = Math.max(4.0, sPath[i + 2] - sPath[i - 2]);
                            dkGrow = Math.max(dkGrow, Math.abs(kPath[i + 2] - kPath[i - 2]) / span2);
                        }
                    }
                    else {
                        dkGrow = Math.max(0, Math.abs(kNext) - Math.abs(kPrev)) / span1;
                    }
                }
                else if (i === 0 && n > 1) {
                    const span1 = Math.max(1.0, sPath[1] - sPath[0]);
                    dkGrow =
                        kPath[0] * kPath[1] < 0
                            ? Math.abs(kPath[1] - kPath[0]) / span1
                            : Math.max(0, Math.abs(kPath[1]) - Math.abs(kPath[0])) / span1;
                }
                let kEff = Math.abs(kPath[i]) + 4.5 * dkGrow;
                if (i > 0)
                    kEff = Math.max(kEff, 0.90 * Math.abs(kPath[i - 1]));
                if (i + 1 < n)
                    kEff = Math.max(kEff, 0.95 * Math.abs(kPath[i + 1]));
                let nearApexBarrier = false;
                for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 8); j++) {
                    if (hasApexBarrier[j] === 1) {
                        nearApexBarrier = true;
                        break;
                    }
                }
                if (nearApexBarrier) {
                    kEff = Math.max(kEff, Math.abs(kCenter[i]) * 1.85);
                    if (i + 1 < n)
                        kEff = Math.max(kEff, Math.abs(kCenter[i + 1]) * 1.85);
                    if (i + 2 < n)
                        kEff = Math.max(kEff, Math.abs(kCenter[i + 2]) * 1.75);
                }
                const localGrip = i + 1 < n ? Math.min(road[i].grip, road[i + 1].grip) : road[i].grip;
                const g = i === 0 ? Math.min(input.grip, localGrip) : localGrip;
                const corridorWidth = i === 0 ? 10.5 : hi[i] - lo[i];
                const widthSafetyScale = corridorWidth < 7.5
                    ? clamp(0.75 + 0.033 * corridorWidth, 0.76, 1.0)
                    : 1.0;
                let vc = maxCornerSpeed(kEff, g, baseCornerSafety * widthSafetyScale);
                if (corridorWidth < 3.0 && i > 0) {
                    vc = Math.min(vc, (21.0 + 5.5 * corridorWidth) * Math.sqrt(g));
                }
                if (road[i].ahead >= followHoldDist) {
                    vc = Math.min(vc, followHoldMaxSpeed);
                }
                vCorner[i] = vc;
                vLimit[i] = vc;
            }
            // Trend-aware blind-horizon guard at 120 m (also safe if wet surface begins just beyond 120 m).
            const endGrip = road[n - 1].grip;
            const kEnd2 = Math.abs(kCenter[n - 2]);
            const kEnd4 = n >= 5 ? Math.abs(kCenter[n - 4]) : kEnd2;
            const kExtrap = kEnd2 + Math.max(0, kEnd2 - kEnd4) * 1.45;
            let vAtHorizon = Math.sqrt((11.5 * 11.5 + 2 * 11.8 * 14.5) * endGrip); // ~21.8 m/s dry
            if (kExtrap > 0.0065) {
                const vTighten = maxCornerSpeed(kExtrap * 1.22, endGrip, 0.91);
                vAtHorizon = Math.min(vAtHorizon, Math.sqrt(vTighten * vTighten + 2 * 8.6 * endGrip * 11.0));
            }
            if (vAtHorizon < vLimit[n - 1]) {
                vLimit[n - 1] = vAtHorizon;
            }
            for (let i = n - 2; i >= 0; i--) {
                const ds = Math.max(0.5, sPath[i + 1] - sPath[i]);
                const g = Math.min(road[i].grip, road[i + 1].grip);
                const vNext = vLimit[i + 1];
                const kSeg = 0.5 * (Math.abs(kPath[i]) + Math.abs(kPath[i + 1]));
                const aBrake = maxStableBrakingDecel(vNext, kSeg, g);
                const allowed = Math.sqrt(vNext * vNext + 2 * aBrake * ds);
                if (allowed < vLimit[i]) {
                    vLimit[i] = allowed;
                }
            }
            const interpPath = (dist) => {
                if (dist <= 0)
                    return { x: px[0], z: pz[0], k: kPath[0] };
                if (dist >= sPath[n - 1])
                    return { x: px[n - 1], z: pz[n - 1], k: kPath[n - 1] };
                for (let i = 0; i < n - 1; i++) {
                    if (sPath[i + 1] >= dist) {
                        const span = Math.max(1e-4, sPath[i + 1] - sPath[i]);
                        const t = clamp((dist - sPath[i]) / span, 0, 1);
                        return {
                            x: px[i] + (px[i + 1] - px[i]) * t,
                            z: pz[i] + (pz[i + 1] - pz[i]) * t,
                            k: kPath[i] + (kPath[i + 1] - kPath[i]) * t
                        };
                    }
                }
                return { x: px[n - 1], z: pz[n - 1], k: kPath[n - 1] };
            };
            const interpVLimit = (dist) => {
                if (dist <= 0)
                    return vLimit[0];
                if (dist >= sPath[n - 1])
                    return vLimit[n - 1];
                for (let i = 0; i < n - 1; i++) {
                    if (sPath[i + 1] >= dist) {
                        const span = Math.max(1e-4, sPath[i + 1] - sPath[i]);
                        const t = clamp((dist - sPath[i]) / span, 0, 1);
                        return vLimit[i] + (vLimit[i + 1] - vLimit[i]) * t;
                    }
                }
                return vLimit[n - 1];
            };
            // Account for 20% curb friction drop (|offset| > 6.9 m on 8.5 m road) not reflected in input.grip.
            const onCurb = road[0].halfWidth > 7.5 && Math.abs(input.offset) > 6.85;
            const effGripNow = input.grip * (onCurb ? 0.8 : 1.0);
            // 6. Steering: exact dynamic feedforward + velocity-frame pursuit + yaw & rear-slip stabilization.
            const leadDist = clamp(absSpeed * 0.115, 1.5, 9.5);
            const leadPt = interpPath(leadDist);
            // Shorten pursuit lookahead slightly when weaving close past an obstacle for sharper precision!
            const nearObstacle = hasObstacle[1] === 1 || hasObstacle[2] === 1 || hasObstacle[3] === 1;
            const lookScale = nearObstacle ? 0.215 : 0.265;
            const lookDist = clamp(3.8 + absSpeed * lookScale, 4.5, nearObstacle ? 13.5 : 17.0);
            const lookPt = interpPath(lookDist);
            const beta = absSpeed > 2.5 ? Math.atan2(input.lateralSpeed, Math.max(speed, 2.5)) : 0;
            const cb = Math.cos(beta);
            const sb = Math.sin(beta);
            const lvx = lookPt.x * cb - lookPt.z * sb;
            const lvz = lookPt.x * sb + lookPt.z * cb;
            const ld2 = lvx * lvx + lvz * lvz;
            const kPursuit = lvz < 0.5
                ? (lvx >= 0 ? 1 : -1) * 0.23
                : ld2 > 1e-3
                    ? (2 * lvx) / ld2
                    : 0;
            const kCmd = clamp(0.45 * leadPt.k + 0.55 * kPursuit, -0.23, 0.23);
            const deltaFF = feedforwardDelta(absSpeed, kCmd, effGripNow, estAx);
            const desiredYawRate = speed * (0.35 * kPath[1] + 0.65 * leadPt.k);
            const yawErr = input.yawRate - desiredYawRate;
            const deltaYawDamp = absSpeed > 3.5 ? -0.036 * yawErr : 0;
            const arNow = -Math.atan2(input.lateralSpeed - CG_B * input.yawRate, Math.max(absSpeed, 2.7));
            let oversteerCounter = 0;
            if (Math.abs(arNow) > 0.118 && absSpeed > 5) {
                oversteerCounter = -0.46 * (arNow - Math.sign(arNow) * 0.118);
            }
            const deltaTarget = deltaFF + deltaYawDamp + oversteerCounter;
            const lock = steeringLock(absSpeed);
            const deltaActuated = deltaTarget + 0.25 * (deltaTarget - estSteer);
            const steer = clamp(deltaActuated / lock, -1, 1);
            // 7. Envelope-consistent longitudinal control + maintenance throttle + rear anti-spin protection.
            const tickPreview = Math.max(0.5, speed * input.dt * 1.4);
            const vEnvNow = interpVLimit(tickPreview);
            const brakeLook = clamp(speed * 0.18, 3.5, 9.5);
            const vEnvAhead = interpVLimit(tickPreview + brakeLook);
            const decelAlongEnv = (speed * speed - vEnvAhead * vEnvAhead) / (2 * brakeLook);
            const aLatNow = Math.max(Math.abs(speed * input.yawRate), speed * speed * Math.abs(kCmd));
            const muNow = 1.32 * effGripNow;
            const downNow = 0.93 * absSpeed * absSpeed;
            const transferNow = clamp((MASS * 0.48 * estAx) / WHEELBASE, -2850, 2600);
            const rearNow = Math.max(2400, (MASS * 9.81 * CG_A) / WHEELBASE + transferNow + 0.57 * downNow);
            const rbNow = muNow * rearNow;
            const maxThrust = Math.max(1500, estimateMaxThrust(absSpeed, estGear));
            const fyRDrive = Math.max(((MASS * CG_A) / WHEELBASE) * aLatNow, rbNow * Math.abs(Math.tanh(12.1 * arNow)));
            const capRDrive = 0.965 * rbNow;
            const xrAvailDrive = fyRDrive < capRDrive
                ? Math.sqrt(capRDrive * capRDrive - fyRDrive * fyRDrive)
                : 0.15 * rbNow;
            let tcLimit = clamp(xrAvailDrive / (0.69 * maxThrust), 0.15, 1.0);
            if (Math.abs(arNow) > 0.13) {
                tcLimit *= clamp(1 - (Math.abs(arNow) - 0.13) * 7.5, 0.1, 1);
            }
            const aCoastGasOff = (0.448 * absSpeed * absSpeed + 181 + MASS * 0.67) / MASS;
            let throttle = 0;
            let brake = 0;
            if (speed < vEnvNow - 0.25) {
                const isBrakingZone = vLimit[0] < vCorner[0] - 1.0;
                const deficit = vEnvNow - speed;
                const rawThrottle = isBrakingZone || deficit > 1.1
                    ? 1.0
                    : clamp(0.25 + deficit * 0.68, 0.05, 1.0);
                throttle = Math.min(rawThrottle, tcLimit);
                brake = 0;
            }
            else if (decelAlongEnv <= aCoastGasOff * 0.80 && speed <= vEnvNow + 0.45) {
                const fyFEst = ((MASS * CG_B) / WHEELBASE) * aLatNow;
                const cornerDrag = 0.448 * absSpeed * absSpeed + 181 + fyFEst * Math.abs(Math.sin(estSteer));
                const fTarget = cornerDrag + MASS * (vEnvNow - speed) * 2.8;
                if (fTarget > 40) {
                    throttle = Math.min(clamp(fTarget / maxThrust, 0.02, 1.0), tcLimit);
                }
                else {
                    throttle = 0;
                }
                brake = 0;
            }
            else {
                throttle = 0;
                const activeBrakeCap = Math.max(4.0, 13.0 * effGripNow + 0.00055 * absSpeed * absSpeed - aCoastGasOff);
                const rawBrake = clamp((decelAlongEnv - aCoastGasOff * 0.75) / activeBrakeCap, 0.04, 1.0);
                const isStraightBraking = aLatNow < 2.0 && Math.abs(arNow) < 0.035 && Math.abs(yawErr) < 0.12;
                if (isStraightBraking) {
                    brake = rawBrake;
                }
                else if (Math.abs(arNow) > 0.14) {
                    brake = 0;
                }
                else {
                    const estTransfer = clamp(rawBrake * 2750, 600, 2750);
                    const rearUnderBrake = Math.max(2900, (MASS * 9.81 * CG_A) / WHEELBASE - estTransfer + 0.57 * downNow);
                    const rbUnderBrake = muNow * rearUnderBrake;
                    const fyRNeeded = Math.max(((MASS * CG_A) / WHEELBASE) * aLatNow, rbUnderBrake * Math.abs(Math.tanh(12.1 * arNow)) * 1.03);
                    const capR = 0.91 * rbUnderBrake;
                    const xrMax = fyRNeeded < capR ? Math.sqrt(capR * capR - fyRNeeded * fyRNeeded) : 0;
                    const maxRearStableBrake = clamp(xrMax / (0.385 * MASS * 14.8), 0.0, 1.0);
                    brake = Math.min(rawBrake, maxRearStableBrake);
                }
                if (absSpeed < 0.8 && brake > 0.32) {
                    brake = 0.32;
                }
            }
            // 8. Closed-loop XR-01 forward rollout safety guard (0.80 s ahead, checking road edges, narrowings & obstacles!).
            const evalRolloutViolation = (candThrottle, candBrake) => {
                let sx = 0;
                let sz = 0;
                let sYaw = 0;
                let su = speed;
                let sv = input.lateralSpeed;
                let sw = input.yawRate;
                let sSteer = estSteer;
                let sAx = estAx;
                const h = 1 / 60;
                let worstExcess = -999;
                let segIdx = 0;
                let traveled = 0;
                for (let step = 0; step < 48; step++) {
                    const spd = Math.abs(su);
                    const dir = su < 0 ? -1 : 1;
                    const simGrip = road[segIdx].grip * (road[segIdx].halfWidth > 7.5 && step === 0 && onCurb ? 0.8 : 1.0);
                    let cmdS = steer;
                    if (step >= 2) {
                        const ld = clamp(3.8 + spd * lookScale, 4.5, nearObstacle ? 13.5 : 17.0);
                        const tgt = interpPath(traveled + ld);
                        const lead = interpPath(traveled + clamp(spd * 0.115, 1.5, 9.5));
                        const dx = tgt.x - sx;
                        const dz = tgt.z - sz;
                        const sBeta = spd > 2.5 ? Math.atan2(sv, Math.max(su, 2.5)) : 0;
                        const totalAng = sYaw + sBeta;
                        const ct = Math.cos(totalAng);
                        const st = Math.sin(totalAng);
                        const lx = dx * ct - dz * st;
                        const lz = dx * st + dz * ct;
                        const d2 = lx * lx + lz * lz;
                        const kp = lz < 0.5 ? (lx >= 0 ? 1 : -1) * 0.23 : d2 > 1e-2 ? (2 * lx) / d2 : 0;
                        const kc = clamp(0.45 * lead.k + 0.55 * kp, -0.23, 0.23);
                        const lk = steeringLock(spd);
                        const dFF = feedforwardDelta(spd, kc, simGrip, sAx);
                        const dYaw = spd > 3.5 ? -0.036 * (sw - su * lead.k) : 0;
                        const sAr = -Math.atan2(sv - CG_B * sw, Math.max(spd, 2.7));
                        const dCnt = Math.abs(sAr) > 0.118 && spd > 5
                            ? -0.46 * (sAr - Math.sign(sAr) * 0.118)
                            : 0;
                        const dTgt = dFF + dYaw + dCnt;
                        cmdS = clamp((dTgt + 0.25 * (dTgt - sSteer)) / lk, -1, 1);
                    }
                    const gCmd = step < 12 ? candThrottle : 0;
                    let bCmd = step < 24 ? candBrake : Math.min(candBrake, 0.30);
                    const sArCheck = -Math.atan2(sv - CG_B * sw, Math.max(spd, 2.7));
                    if (Math.abs(sArCheck) > 0.14)
                        bCmd = 0;
                    const lk = steeringLock(spd);
                    const des = cmdS * lk;
                    sSteer += clamp((des - sSteer) * (cmdS !== 0 ? 7.4 : 10) * h, -1.62 * h, 1.62 * h);
                    const mu = 1.32 * simGrip;
                    const down = 0.93 * spd * spd;
                    const transfer = clamp((MASS * 0.48 * sAx) / WHEELBASE, -2850, 2600);
                    const front = Math.max(2000, (MASS * 9.81 * CG_B) / WHEELBASE - transfer + 0.43 * down);
                    const rear = Math.max(2000, (MASS * 9.81 * CG_A) / WHEELBASE + transfer + 0.57 * down);
                    const fb = mu * front;
                    const rb = mu * rear;
                    const thrust = gCmd * estimateMaxThrust(spd, estGear);
                    const maxB = bCmd * MASS * 14.8;
                    const Xf = clamp(thrust * 0.31 - dir * maxB * 0.615, -fb * 0.94, fb * 0.94);
                    const Xr = clamp(thrust * 0.69 - dir * maxB * 0.385, -rb * 0.94, rb * 0.94);
                    const af = sSteer * dir - Math.atan2(sv + CG_A * sw, Math.max(spd, 2.7));
                    const ar = -Math.atan2(sv - CG_B * sw, Math.max(spd, 2.7));
                    const FyF = Math.sqrt(Math.max(0, fb * fb - Xf * Xf)) * Math.tanh(10.5 * af);
                    const FyR = Math.sqrt(Math.max(0, rb * rb - Xr * Xr)) * Math.tanh(12.1 * ar);
                    const csD = Math.cos(sSteer);
                    const snD = Math.sin(sSteer);
                    const FX = Xf * csD - FyF * snD;
                    const FY = FyF * csD + Xf * snD;
                    const drag = 0.448 * su * spd + Math.tanh(su * 1.6) * (181 + (gCmd === 0 ? MASS * 0.67 : 0));
                    const ax = (FX + Xr - drag) / MASS;
                    const ay = (FY + FyR) / MASS;
                    const yawAcc = (CG_A * FY - CG_B * FyR) / INERTIA;
                    const dyn = clamp((spd - 2.6) / 4, 0, 1);
                    const kYaw = (su * Math.tan(sSteer)) / WHEELBASE;
                    sw = kYaw + (sw + yawAcc * h - kYaw) * dyn;
                    sv = CG_B * kYaw + (sv + (ay - sw * su) * h - CG_B * kYaw) * dyn;
                    if (spd > 5) {
                        const lim = (1.2 * mu * 9.81) / spd;
                        sw += clamp(clamp(sw, -lim, lim) - sw, -0.064, 0.064);
                        sv *= 1 - h * Math.min(3, Math.max(0, Math.abs(sv) - 2.5) * 0.8);
                    }
                    su = clamp(su + (ax + sw * sv) * h, 0, 82);
                    sYaw += sw * h;
                    const cy = Math.cos(sYaw);
                    const sy = Math.sin(sYaw);
                    const stepDx = h * (sy * su + cy * sv);
                    const stepDz = h * (cy * su - sy * sv);
                    sx += stepDx;
                    sz += stepDz;
                    traveled += hypot2(stepDx, stepDz);
                    sAx += (ax - sAx) * 0.16;
                    while (segIdx + 1 < n - 1) {
                        const dCur = (sx - cx[segIdx]) * (sx - cx[segIdx]) + (sz - cz[segIdx]) * (sz - cz[segIdx]);
                        const dNxt = (sx - cx[segIdx + 1]) * (sx - cx[segIdx + 1]) +
                            (sz - cz[segIdx + 1]) * (sz - cz[segIdx + 1]);
                        if (dNxt <= dCur)
                            segIdx++;
                        else
                            break;
                    }
                    if (segIdx >= n - 2)
                        break;
                    const latOff = (sx - cx[segIdx]) * nx[segIdx] + (sz - cz[segIdx]) * nz[segIdx];
                    const safeEdge = Math.max(0.15, Math.min(6.62, road[segIdx].halfWidth - 1.35));
                    const corridorExcess = Math.max(lo[segIdx] - 1.25 - latOff, latOff - (hi[segIdx] + 1.25));
                    let excess = Math.max(Math.abs(latOff) - safeEdge, corridorExcess);
                    if (hasObstacle[segIdx] === 1) {
                        const obsExcess = Math.max(hardLo[segIdx] + 0.18 - latOff, latOff - (hardHi[segIdx] - 0.18));
                        if (obsExcess > excess)
                            excess = obsExcess;
                    }
                    if (excess > worstExcess)
                        worstExcess = excess;
                }
                return worstExcess;
            };
            const baseViolation = evalRolloutViolation(throttle, brake);
            if (baseViolation > 0 && absSpeed > 4) {
                let bestViolation = baseViolation;
                let bestT = throttle;
                let bestB = brake;
                const candidates = [
                    [0, Math.max(brake, 0)],
                    [0, Math.max(brake, 0.30)],
                    [0, Math.max(brake, 0.56)],
                    [0, Math.max(brake, 0.85)]
                ];
                for (let c = 0; c < candidates.length; c++) {
                    const ct = candidates[c][0];
                    const cbk = candidates[c][1];
                    if (Math.abs(arNow) > 0.135 && cbk > brake + 0.05)
                        continue;
                    const v = evalRolloutViolation(ct, cbk);
                    if (v < bestViolation - 0.015) {
                        bestViolation = v;
                        bestT = ct;
                        bestB = cbk;
                    }
                }
                throttle = bestT;
                brake = bestB;
            }
            if (throttle > 0.25 && speed < 0.35) {
                stuckTime += input.dt;
            }
            else if (speed > 1.2) {
                stuckTime = 0;
            }
            const cmd = {
                steer: clamp(steer, -1, 1),
                throttle: clamp(throttle, 0, 1),
                brake: clamp(brake, 0, 1)
            };
            lastCmd = cmd;
            return cmd;
        }
    };
}

return exports.createPilot;})();