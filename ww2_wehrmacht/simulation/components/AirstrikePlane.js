/**
 * One plane of an airstrip flight (see Airstrike.js). The plane is a UnitMotionFlying unit that is never given
 * orders: this component flies it along a list of waypoints through UnitMotionFlying.MoveToPointRange.
 *
 *  1. take off down the runway and climb out
 *  2. fly the attack run(s) over the target. Bombers release their bombs on the way over the target,
 *     fighters fire bursts onto the ground ahead of them while the aim point is inside the strafed strip.
 *  3. line up with the runway axis, then land (UnitMotionFlying lands straight ahead of where it is told to stop,
 *     so the approach starts on the extended runway axis) and disappear.
 *
 * A plane that is shot down, or has no airstrip to land on any more, crashes. Planes carry the class "Aircraft",
 * which only units that also carry "AntiAir" can attack (zz_AirstrikeHooks.js).
 */
function AirstrikePlane() {}

AirstrikePlane.prototype.Schema = "<empty/>";

/** Seconds a flight may last before the plane is considered lost */
AirstrikePlane.prototype.MAX_FLIGHT_TIME = 150000;
/** Metres between two planes of the flight when they fly their runs side by side */
AirstrikePlane.prototype.FORMATION_SPACING = 26;
/** Metres before the target where the run is flown straight and level, and how far past it the plane flies on */
AirstrikePlane.prototype.RUN_IN = 260;
AirstrikePlane.prototype.RUN_OUT = 200;
/** Metres before the runway start where the landing glide begins (runway axis) */
AirstrikePlane.prototype.LANDING_LEAD = 70;
/** Metres before that, on the axis, where the approach is lined up */
AirstrikePlane.prototype.APPROACH_DISTANCE = 300;

AirstrikePlane.prototype.BOMB_GRAVITY = 25;
AirstrikePlane.prototype.BOMB_ACTOR = "projectiles/howitzer_shell.xml";
AirstrikePlane.prototype.BOMB_IMPACT_ACTOR = "props/special/naval_explosion.xml";
AirstrikePlane.prototype.BOMB_SOUND = "attack/impact/he_explosion_large.xml";
AirstrikePlane.prototype.GUN_LEAD = 60;
AirstrikePlane.prototype.GUN_SPEED = 300;
AirstrikePlane.prototype.GUN_ACTOR = "projectiles/bullet_tracer.xml";
AirstrikePlane.prototype.GUN_IMPACT_ACTOR = "props/special/bullet_impact.xml";
AirstrikePlane.prototype.GUN_SOUND = "attack/weapon/machine_gun.xml";
AirstrikePlane.prototype.GUN_IMPACT_SOUND = "attack/impact/bullet_impact.xml";
AirstrikePlane.prototype.CRASH_ACTOR = "projectiles/tank_shell.xml";
AirstrikePlane.prototype.CRASH_IMPACT_ACTOR = "props/special/naval_explosion.xml";
AirstrikePlane.prototype.CRASH_SOUND = "attack/impact/he_explosion_large.xml";

AirstrikePlane.prototype.Init = function()
{
	this.state = "idle";
};

/**
 * @param {Object} p - Flight parameters from Airstrike.SpawnPlane: { airstrip, mission, slot, count, x, z, runway, bomb | guns }.
 */
AirstrikePlane.prototype.Start = function(p)
{
	this.p = p;
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	this.startTime = cmpTimer.GetTime();
	this.BuildFlightPlan();

	this.index = 0;
	this.state = "flying";
	Engine.QueryInterface(this.entity, IID_UnitMotion).MoveToPointRange(this.waypoints[0].x, this.waypoints[0].z, 0, this.waypoints[0].radius);
	this.timer = cmpTimer.SetInterval(this.entity, IID_AirstrikePlane, "Tick", 100, 100, null);
};

AirstrikePlane.prototype.BuildFlightPlan = function()
{
	const p = this.p;
	const rw = p.runway;
	const toTarget = { "x": p.x - rw.x, "z": p.z - rw.z };
	const length = Math.hypot(toTarget.x, toTarget.z);
	// The run comes from the airstrip (or along the runway when the target is right on top of it)
	const u = length > 120 ? { "x": toTarget.x / length, "z": toTarget.z / length } : { "x": rw.dir.x, "z": rw.dir.z };
	const perp = { "x": -u.z, "z": u.x };
	const lateral = (p.slot - (p.count - 1) / 2) * this.FORMATION_SPACING;
	this.perp = perp;
	this.lateral = lateral;

	const at = (dir, along, side = lateral) => ({
		"x": p.x + dir.x * along + perp.x * side,
		"z": p.z + dir.z * along + perp.z * side
	});

	const waypoints = [];
	// Climb out straight along the runway
	waypoints.push({
		"x": rw.x + rw.dir.x * (rw.length / 2 + 160),
		"z": rw.z + rw.dir.z * (rw.length / 2 + 160),
		"radius": 45, "act": "none"
	});

	const passes = this.p.mission == "bomb" ? 1 : this.p.guns.passes;
	this.passes = [];
	for (let k = 0; k < passes; ++k)
	{
		// Odd passes fly back the other way
		const sign = k % 2 ? -1 : 1;
		const dir = { "x": u.x * sign, "z": u.z * sign };
		this.passes.push({ "dir": dir });
		const start = at(dir, -this.RUN_IN);
		const end = at(dir, this.RUN_OUT);
		waypoints.push({ "x": start.x, "z": start.z, "radius": 45, "act": "none", "pass": k });
		waypoints.push({ "x": end.x, "z": end.z, "radius": 45, "act": "attack", "pass": k });
	}

	// Return: line up with the runway axis, then start the landing glide
	waypoints.push({
		"x": rw.x - rw.dir.x * (rw.length / 2 + this.APPROACH_DISTANCE),
		"z": rw.z - rw.dir.z * (rw.length / 2 + this.APPROACH_DISTANCE),
		"radius": 45, "act": "none", "return": true
	});
	waypoints.push({
		"x": rw.x - rw.dir.x * (rw.length / 2 + this.LANDING_LEAD),
		"z": rw.z - rw.dir.z * (rw.length / 2 + this.LANDING_LEAD),
		"radius": 20, "act": "land", "return": true
	});
	this.waypoints = waypoints;
};

/** Plans the bombs of the current pass: along-track offsets (relative to the target) and lateral jitter. */
AirstrikePlane.prototype.PlanBombs = function()
{
	const bomb = this.p.bomb;
	this.bombPlan = [];
	for (let i = 0; i < bomb.bombs; ++i)
		this.bombPlan.push({
			"s": -bomb.spread + 2 * bomb.spread * (i + 0.5) / bomb.bombs,
			"side": randFloat(-5, 5)
		});
	this.nextBomb = 0;
};

AirstrikePlane.prototype.Tick = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	const cmpMotion = Engine.QueryInterface(this.entity, IID_UnitMotion);
	if (!cmpPosition || !cmpPosition.IsInWorld() || !cmpMotion)
		return;

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const now = cmpTimer.GetTime();

	if (this.state == "landed")
		return;

	if (now - this.startTime > this.MAX_FLIGHT_TIME)
	{
		this.Crash();
		return;
	}

	if (this.state == "landing")
	{
		// UnitMotionFlying clears its target once the plane has rolled to a stop
		if (!cmpMotion.IsMoveRequested())
			this.Landed(cmpTimer);
		return;
	}

	const pos = cmpPosition.GetPosition();
	const heading = cmpPosition.GetRotation().y;
	const wp = this.waypoints[this.index];

	if (this.state == "approach")
	{
		// Lined up on the runway axis: stop the engine and glide down (UnitMotionFlying lands straight ahead)
		if (this.Reached(wp, pos, heading))
		{
			this.state = "landing";
			cmpMotion.StopMoving();
		}
		return;
	}

	if (wp.act == "attack" && this.activePass !== wp.pass)
	{
		this.activePass = wp.pass;
		this.nextBurst = 0;
		if (this.p.mission == "bomb")
			this.PlanBombs();
	}
	if (wp.act == "attack")
	{
		if (this.p.mission == "bomb")
			this.BombRun(pos, cmpMotion);
		else
			this.Strafe(pos, heading, now);
	}

	if (this.Reached(wp, pos, heading))
		this.NextWaypoint(cmpMotion);
};

AirstrikePlane.prototype.Reached = function(wp, pos, heading)
{
	const dx = wp.x - pos.x;
	const dz = wp.z - pos.z;
	const distance = Math.hypot(dx, dz);
	if (distance < wp.radius)
		return true;
	// Flew past it (the plane cannot turn tight enough to hit the circle)
	return distance < wp.radius * 4 && dx * Math.sin(heading) + dz * Math.cos(heading) < 0;
};

AirstrikePlane.prototype.NextWaypoint = function(cmpMotion)
{
	const previous = this.waypoints[this.index];
	if (previous.act == "attack")
		this.activePass = undefined;

	++this.index;
	const wp = this.waypoints[this.index];
	if (wp.return && !Engine.QueryInterface(this.p.airstrip, IID_Airstrike))
	{
		// Nowhere to land any more
		this.Crash();
		return;
	}

	if (wp.act == "land")
		this.state = "approach";
	cmpMotion.MoveToPointRange(wp.x, wp.z, 0, wp.radius);
};

/**
 * Bombers: each bomb is released early enough to fall onto its planned point while the plane is
 * still moving at its current speed.
 */
AirstrikePlane.prototype.BombRun = function(pos, cmpMotion)
{
	const pass = this.passes[this.activePass];
	const bomb = this.p.bomb;
	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	const along = (pos.x - this.p.x) * pass.dir.x + (pos.z - this.p.z) * pass.dir.z;
	const speed = cmpMotion.GetCurrentSpeed();

	while (this.nextBomb < this.bombPlan.length)
	{
		const plan = this.bombPlan[this.nextBomb];
		const x = this.p.x + pass.dir.x * plan.s + this.perp.x * (this.lateral + plan.side);
		const z = this.p.z + pass.dir.z * plan.s + this.perp.z * (this.lateral + plan.side);
		const ground = cmpTerrain.GetGroundLevel(x, z);
		const fall = Math.sqrt(2 * Math.max(5, pos.y - ground) / this.BOMB_GRAVITY);
		if (along + speed * fall < plan.s)
			break;

		this.DropBomb(pos, new Vector3D(x, ground, z), fall, bomb);
		++this.nextBomb;
	}
};

AirstrikePlane.prototype.DropBomb = function(pos, target, fall, bomb)
{
	const launch = new Vector3D(pos.x, pos.y - 1, pos.z);
	const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
	const speed = Math.max(1, launch.horizDistanceTo(target) / fall);
	const projectileId = cmpProjectileManager.LaunchProjectileAtPoint(launch, target, speed, this.BOMB_GRAVITY,
		this.BOMB_ACTOR, this.BOMB_IMPACT_ACTOR, 2.0);

	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	// The bomb lands whether or not the plane survives, so the impact runs on the system entity
	Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "Impact", fall * 1000, {
		"position": target,
		"projectileId": projectileId,
		"attacker": this.entity,
		"attackerOwner": cmpOwnership ? cmpOwnership.GetOwner() : INVALID_PLAYER,
		"radius": bomb.radius,
		"crush": bomb.crush,
		"sound": this.BOMB_SOUND
	});
};

/**
 * Fighters: while the point ahead of the plane is inside the strafed strip, fire a burst onto the ground there.
 */
AirstrikePlane.prototype.Strafe = function(pos, heading, now)
{
	if (now < this.nextBurst)
		return;

	const guns = this.p.guns;
	const pass = this.passes[this.activePass];
	const forward = { "x": Math.sin(heading), "z": Math.cos(heading) };
	const side = randFloat(-12, 12);
	const x = pos.x + forward.x * this.GUN_LEAD - forward.z * side;
	const z = pos.z + forward.z * this.GUN_LEAD + forward.x * side;
	const along = (x - this.p.x) * pass.dir.x + (z - this.p.z) * pass.dir.z;
	if (Math.abs(along) > guns.spread)
		return;

	this.nextBurst = now + guns.interval;

	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	const target = new Vector3D(x, cmpTerrain.GetGroundLevel(x, z), z);
	const launch = new Vector3D(pos.x, pos.y - 1, pos.z);
	const flight = Math.sqrt(launch.horizDistanceToSquared(target) + (launch.y - target.y) * (launch.y - target.y)) / this.GUN_SPEED;
	const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
	const projectileId = cmpProjectileManager.LaunchProjectileAtPoint(launch, target,
		Math.max(1, launch.horizDistanceTo(target) / flight), 0, this.GUN_ACTOR, this.GUN_IMPACT_ACTOR, 0.5);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager).PlaySoundGroupAtPosition(this.GUN_SOUND, launch);

	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "Strafe", flight * 1000, {
		"position": target,
		"projectileId": projectileId,
		"attacker": this.entity,
		"attackerOwner": cmpOwnership ? cmpOwnership.GetOwner() : INVALID_PLAYER,
		"radius": guns.radius,
		"pierce": guns.pierce,
		"crush": guns.crush,
		"infantryMultiplier": guns.infantryMultiplier,
		"sound": this.GUN_IMPACT_SOUND
	});
};

AirstrikePlane.prototype.Landed = function(cmpTimer)
{
	this.state = "landed";
	if (this.timer)
		cmpTimer.CancelTimer(this.timer);
	this.timer = undefined;
	// Taxi for a moment, then park (the plane leaves the map)
	cmpTimer.SetTimeout(this.entity, IID_AirstrikePlane, "Park", 1800, null);
};

AirstrikePlane.prototype.Park = function()
{
	this.parked = true;
	Engine.DestroyEntity(this.entity);
};

/** Out of fuel, out of runway, or just too long in the air */
AirstrikePlane.prototype.Crash = function()
{
	const cmpHealth = Engine.QueryInterface(this.entity, IID_Health);
	if (cmpHealth)
		cmpHealth.Kill();
	else
		Engine.DestroyEntity(this.entity);
};

AirstrikePlane.prototype.OnDestroy = function()
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	if (this.timer)
		cmpTimer.CancelTimer(this.timer);
	this.timer = undefined;

	if (this.p)
	{
		const cmpAirstrike = Engine.QueryInterface(this.p.airstrip, IID_Airstrike);
		if (cmpAirstrike)
			cmpAirstrike.PlaneDone(this.entity);
	}

	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (this.parked || this.state == "idle" || !cmpPosition || !cmpPosition.IsInWorld())
		return;

	// Shot down or crashed: a fireball where it hits the ground
	const pos = cmpPosition.GetPosition();
	const ground = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain).GetGroundLevel(pos.x, pos.z);
	if (pos.y - ground < 1)
		return;
	const launch = new Vector3D(pos.x, pos.y, pos.z);
	const target = new Vector3D(pos.x, ground, pos.z);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager).LaunchProjectileAtPoint(launch, target, 4, 25,
		this.CRASH_ACTOR, this.CRASH_IMPACT_ACTOR, 2.5);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager).PlaySoundGroupAtPosition(this.CRASH_SOUND, target);
};

Engine.RegisterComponentType(IID_AirstrikePlane, "AirstrikePlane", AirstrikePlane);
