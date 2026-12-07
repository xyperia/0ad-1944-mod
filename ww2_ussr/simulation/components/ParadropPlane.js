/**
 * The transport plane of a paradrop (see Paradrop.js). It appears at the map edge already in the air and flies a
 * straight line over the drop point to the opposite edge, where it disappears. When it passes the drop point the
 * squad is dropped: each unit is created at the height of the plane and sinks to the ground under a parachute
 * (ParachuteDescent.js).
 *
 * The plane is a UnitMotionFlying unit that is never given orders. Planes carry the class "Aircraft", which only
 * units that also carry "AntiAir" can attack (zz_AirstrikeHooks.js). A plane that is shot down before the drop
 * point drops nothing.
 */
function ParadropPlane() {}

ParadropPlane.prototype.Schema = "<empty/>";

/** Longest flight (ms) before the plane is removed whatever happens */
ParadropPlane.prototype.MAX_FLIGHT_TIME = 240000;
/** Metres between two paratroopers along the flight line */
ParadropPlane.prototype.STICK_SPACING = 7;
/** Metres sideways a paratrooper is scattered */
ParadropPlane.prototype.SCATTER = 3;
/** Metres from the exit point where the plane is removed */
ParadropPlane.prototype.EXIT_RADIUS = 40;

ParadropPlane.prototype.CRASH_ACTOR = "projectiles/tank_shell.xml";
ParadropPlane.prototype.CRASH_IMPACT_ACTOR = "props/special/naval_explosion.xml";
ParadropPlane.prototype.CRASH_SOUND = "attack/impact/he_explosion_large.xml";

ParadropPlane.prototype.Init = function()
{
	this.state = "idle";
};

/**
 * @param {Object} p - { paradrop, x, z, dir, exit, squad, count, owner } from Paradrop.SpawnPlane.
 */
ParadropPlane.prototype.Start = function(p)
{
	this.p = p;
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	this.startTime = cmpTimer.GetTime();

	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	const cmpMotion = Engine.QueryInterface(this.entity, IID_UnitMotion);
	const pos = cmpPosition.GetPosition2D();
	const ground = Math.max(
		Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain).GetGroundLevel(pos.x, pos.y),
		Engine.QueryInterface(SYSTEM_ENTITY, IID_WaterManager).GetWaterLevel(pos.x, pos.y));
	cmpPosition.SetHeightFixed(ground + +cmpMotion.template.FlyingHeight);

	// Already in the air at cruising speed (UnitMotionFlying would otherwise do a ground roll first)
	cmpMotion.onGround = false;
	cmpMotion.speed = +cmpMotion.template.MaxSpeed;
	cmpMotion.MoveToPointRange(p.exit.x, p.exit.z, 0, this.EXIT_RADIUS);

	this.dropped = false;
	this.state = "flying";
	this.timer = cmpTimer.SetInterval(this.entity, IID_ParadropPlane, "Tick", 100, 100, null);
};

ParadropPlane.prototype.Tick = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return;

	const now = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime();
	if (now - this.startTime > this.MAX_FLIGHT_TIME)
	{
		this.Leave();
		return;
	}

	const p = this.p;
	const pos = cmpPosition.GetPosition();
	const along = (pos.x - p.x) * p.dir.x + (pos.z - p.z) * p.dir.z;

	if (!this.dropped)
	{
		// The stick of troopers trails behind the plane, so release when its middle is over the target
		const half = (p.count - 1) / 2 * this.STICK_SPACING;
		if (along >= half)
		{
			this.dropped = true;
			this.Drop(pos);
		}
	}

	if (Math.hypot(p.exit.x - pos.x, p.exit.z - pos.z) < this.EXIT_RADIUS ||
		(this.dropped && (pos.x - p.exit.x) * p.dir.x + (pos.z - p.exit.z) * p.dir.z > 0))
		this.Leave();
};

ParadropPlane.prototype.Drop = function(pos)
{
	const p = this.p;
	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	for (let i = 0; i < p.count; ++i)
	{
		const behind = i * this.STICK_SPACING;
		const side = randFloat(-this.SCATTER, this.SCATTER);
		const x = pos.x - p.dir.x * behind - p.dir.z * side;
		const z = pos.z - p.dir.z * behind + p.dir.x * side;

		const unit = Engine.AddEntity(p.squad);
		const cmpUnitPosition = Engine.QueryInterface(unit, IID_Position);
		const cmpOwnership = Engine.QueryInterface(unit, IID_Ownership);
		const cmpDescent = Engine.QueryInterface(unit, IID_ParachuteDescent);
		if (!cmpUnitPosition || !cmpOwnership)
		{
			Engine.DestroyEntity(unit);
			continue;
		}

		cmpOwnership.SetOwner(p.owner);
		cmpUnitPosition.JumpTo(x, z);
		cmpUnitPosition.SetYRotation(randFloat(0, 2 * Math.PI));
		if (cmpDescent)
			cmpDescent.Start(Math.max(5, pos.y - cmpTerrain.GetGroundLevel(x, z) - 3));
	}

	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"type": "text",
		"players": [p.owner],
		"message": markForTranslation("Shock troopers are jumping!"),
		"translateMessage": true
	});
};

/** The plane has flown out of the map (or timed out): it vanishes without a crash. */
ParadropPlane.prototype.Leave = function()
{
	this.parked = true;
	Engine.DestroyEntity(this.entity);
};

ParadropPlane.prototype.OnDestroy = function()
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	if (this.timer)
		cmpTimer.CancelTimer(this.timer);
	this.timer = undefined;

	if (this.p)
	{
		const cmpParadrop = Engine.QueryInterface(this.p.paradrop, IID_Paradrop);
		if (cmpParadrop)
			cmpParadrop.PlaneDone(this.entity);
	}

	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (this.parked || this.state == "idle" || !cmpPosition || !cmpPosition.IsInWorld())
		return;

	// Shot down: a fireball where it hits the ground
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

Engine.RegisterComponentType(IID_ParadropPlane, "ParadropPlane", ParadropPlane);
