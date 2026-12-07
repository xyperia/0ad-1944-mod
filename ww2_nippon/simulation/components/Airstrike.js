/**
 * Airstrip air support. A structure with this component offers two missions, "bomb" (a bomber flight carpet-bombs
 * the target area) and "guns" (a fighter flight strafes it: lethal to infantry, weak against buildings). The
 * player picks a point inside their line of sight and sends the "airstrike" command. After `Delay` ms `Count`
 * planes take off from the runway one after the other, fly the mission (see AirstrikePlane.js), return and land
 * on the strip. Only one mission can be in the air at a time and the strip then reloads for `Cooldown` ms.
 *
 * The runway lies along the airstrip's facing direction and is `RunwayLength` metres long.
 */
function Airstrike() {}

Airstrike.prototype.Schema =
	"<element name='RunwayLength' a:help='Length of the runway in metres (along the structure facing)'><ref name='nonNegativeDecimal'/></element>" +
	"<element name='Bomb'><interleave>" +
		"<element name='Plane'><text/></element>" +
		"<element name='Count' a:help='Planes per flight'><data type='positiveInteger'/></element>" +
		"<element name='Cost'><interleave>" +
			"<element name='food'><data type='nonNegativeInteger'/></element>" +
			"<element name='wood'><data type='nonNegativeInteger'/></element>" +
			"<element name='stone'><data type='nonNegativeInteger'/></element>" +
			"<element name='metal'><data type='nonNegativeInteger'/></element>" +
		"</interleave></element>" +
		"<element name='Cooldown' a:help='Milliseconds before the next mission can be called'><data type='nonNegativeInteger'/></element>" +
		"<element name='Delay' a:help='Milliseconds between the call and the first take-off'><data type='nonNegativeInteger'/></element>" +
		"<element name='Bombs' a:help='Bombs per plane'><data type='positiveInteger'/></element>" +
		"<element name='BlastRadius' a:help='Splash radius of one bomb'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='Crush' a:help='Crush damage of one bomb at its centre'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='Spread' a:help='Half length of the bombed strip along the flight path'><ref name='nonNegativeDecimal'/></element>" +
	"</interleave></element>" +
	"<element name='Guns'><interleave>" +
		"<element name='Plane'><text/></element>" +
		"<element name='Count'><data type='positiveInteger'/></element>" +
		"<element name='Cost'><interleave>" +
			"<element name='food'><data type='nonNegativeInteger'/></element>" +
			"<element name='wood'><data type='nonNegativeInteger'/></element>" +
			"<element name='stone'><data type='nonNegativeInteger'/></element>" +
			"<element name='metal'><data type='nonNegativeInteger'/></element>" +
		"</interleave></element>" +
		"<element name='Cooldown'><data type='nonNegativeInteger'/></element>" +
		"<element name='Delay'><data type='nonNegativeInteger'/></element>" +
		"<element name='Passes' a:help='Strafing runs per plane'><data type='positiveInteger'/></element>" +
		"<element name='Interval' a:help='Milliseconds between two bursts of a strafing run'><data type='positiveInteger'/></element>" +
		"<element name='Radius' a:help='Splash radius of one burst'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='Pierce' a:help='Pierce damage of one burst at its centre'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='Crush' a:help='Crush damage of one burst at its centre'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='InfantryMultiplier' a:help='Damage multiplier against infantry'><ref name='nonNegativeDecimal'/></element>" +
		"<element name='Spread' a:help='Half length of the strafed strip along the flight path'><ref name='nonNegativeDecimal'/></element>" +
	"</interleave></element>";

Airstrike.prototype.MISSIONS = { "bomb": "Bomb", "guns": "Guns" };
/** Time between two take-offs of a flight, ms */
Airstrike.prototype.TAKEOFF_INTERVAL = 1800;

Airstrike.prototype.Init = function()
{
	this.readyTime = 0;
	this.planes = [];
	this.pendingSpawns = 0;
	this.mission = undefined;
	RegisterAirstrikeCommand();
};

Airstrike.prototype.OnDeserialized = function()
{
	RegisterAirstrikeCommand();
};

Airstrike.prototype.GetMissionTemplate = function(mission)
{
	return this.MISSIONS[mission] && this.template[this.MISSIONS[mission]];
};

Airstrike.prototype.GetMissionCost = function(mission)
{
	const cost = {};
	const tmpl = this.GetMissionTemplate(mission);
	for (const type in tmpl.Cost)
		if (+tmpl.Cost[type])
			cost[type] = +tmpl.Cost[type];
	return cost;
};

Airstrike.prototype.GetRemainingCooldown = function()
{
	return Math.max(0, this.readyTime - Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime());
};

Airstrike.prototype.IsAirborne = function()
{
	return this.planes.length > 0 || this.pendingSpawns > 0;
};

/** For the GUI (see zz_AirstrikeHooks.js) */
Airstrike.prototype.GetStatus = function()
{
	const status = { "airborne": this.IsAirborne(), "remaining": this.GetRemainingCooldown(), "missions": {} };
	for (const mission in this.MISSIONS)
	{
		const tmpl = this.GetMissionTemplate(mission);
		status.missions[mission] = {
			"cost": this.GetMissionCost(mission),
			"cooldown": +tmpl.Cooldown,
			"delay": +tmpl.Delay,
			"count": +tmpl.Count
		};
	}
	return status;
};

Airstrike.prototype.Notify = function(message)
{
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	if (!cmpOwnership)
		return;
	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"type": "text",
		"players": [cmpOwnership.GetOwner()],
		"message": message,
		"translateMessage": true
	});
};

/** Where the runway starts (a point on the ground) and the unit vector the planes take off along. */
Airstrike.prototype.GetRunway = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return undefined;

	const pos = cmpPosition.GetPosition2D();
	const angle = cmpPosition.GetRotation().y;
	const length = +this.template.RunwayLength;
	const dir = { "x": Math.sin(angle), "z": Math.cos(angle) };
	return {
		"angle": angle,
		"dir": dir,
		"length": length,
		"x": pos.x,
		"z": pos.y,
		"startX": pos.x - dir.x * length / 2,
		"startZ": pos.y - dir.z * length / 2
	};
};

/**
 * Calls a mission on (x, z).
 * @return {boolean} Whether it was accepted.
 */
Airstrike.prototype.Order = function(mission, x, z)
{
	const tmpl = this.GetMissionTemplate(mission);
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	const runway = this.GetRunway();
	if (!tmpl || !cmpOwnership || !runway)
		return false;

	if (this.IsAirborne())
	{
		this.Notify(markForTranslation("The flight is still in the air."));
		return false;
	}

	if (this.GetRemainingCooldown() > 0)
	{
		this.Notify(markForTranslation("The airstrip is still preparing the next flight."));
		return false;
	}

	const owner = cmpOwnership.GetOwner();
	const cmpRangeManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager);
	if (cmpRangeManager.GetLosVisibilityPosition(x, z, owner) != "visible")
	{
		this.Notify(markForTranslation("The target is not in sight."));
		return false;
	}

	const cmpPlayer = QueryOwnerInterface(this.entity, IID_Player);
	if (!cmpPlayer || !cmpPlayer.TrySubtractResources(this.GetMissionCost(mission)))
		return false;

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const delay = +tmpl.Delay;
	this.readyTime = cmpTimer.GetTime() + +tmpl.Cooldown;
	this.mission = mission;
	this.pendingSpawns = +tmpl.Count;

	// Target marker for the whole mission
	const marker = Engine.AddEntity("special/radio_barrage_marker");
	const cmpMarkerPosition = Engine.QueryInterface(marker, IID_Position);
	if (cmpMarkerPosition)
		cmpMarkerPosition.JumpTo(x, z);
	const cmpMarkerOwnership = Engine.QueryInterface(marker, IID_Ownership);
	if (cmpMarkerOwnership)
		cmpMarkerOwnership.SetOwner(owner);
	this.marker = marker;

	for (let i = 0; i < +tmpl.Count; ++i)
		cmpTimer.SetTimeout(this.entity, IID_Airstrike, "SpawnPlane", delay + i * this.TAKEOFF_INTERVAL, {
			"mission": mission,
			"slot": i,
			"x": x,
			"z": z,
			"owner": owner
		});

	this.Notify(mission == "bomb" ?
		markForTranslation("Bomb mission ordered. The bombers are taking off!") :
		markForTranslation("Gun support ordered. The fighters are taking off!"));
	return true;
};

Airstrike.prototype.SpawnPlane = function(data)
{
	--this.pendingSpawns;
	const tmpl = this.GetMissionTemplate(data.mission);
	const runway = this.GetRunway();
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	if (!tmpl || !runway || !cmpOwnership)
	{
		this.CheckMissionEnd();
		return;
	}

	const plane = Engine.AddEntity(tmpl.Plane);
	const cmpPosition = Engine.QueryInterface(plane, IID_Position);
	const cmpPlaneOwnership = Engine.QueryInterface(plane, IID_Ownership);
	const cmpAirstrikePlane = Engine.QueryInterface(plane, IID_AirstrikePlane);
	if (!cmpPosition || !cmpPlaneOwnership || !cmpAirstrikePlane)
	{
		if (plane)
			Engine.DestroyEntity(plane);
		this.CheckMissionEnd();
		return;
	}

	cmpPlaneOwnership.SetOwner(cmpOwnership.GetOwner());
	// Start of the runway, a few metres in so the wings stay over the strip
	cmpPosition.JumpTo(runway.startX + runway.dir.x * 6, runway.startZ + runway.dir.z * 6);
	cmpPosition.SetYRotation(runway.angle);

	this.planes.push(plane);
	const params = {
		"airstrip": this.entity,
		"mission": data.mission,
		"slot": data.slot,
		"count": +tmpl.Count,
		"x": data.x,
		"z": data.z,
		"runway": runway
	};
	if (data.mission == "bomb")
		params.bomb = {
			"bombs": +tmpl.Bombs,
			"radius": +tmpl.BlastRadius,
			"crush": +tmpl.Crush,
			"spread": +tmpl.Spread
		};
	else
		params.guns = {
			"passes": +tmpl.Passes,
			"interval": +tmpl.Interval,
			"radius": +tmpl.Radius,
			"pierce": +tmpl.Pierce,
			"crush": +tmpl.Crush,
			"infantryMultiplier": +tmpl.InfantryMultiplier,
			"spread": +tmpl.Spread
		};
	cmpAirstrikePlane.Start(params);
};

/** Called by a plane when it has landed, was shot down or otherwise left the mission. */
Airstrike.prototype.PlaneDone = function(plane)
{
	const index = this.planes.indexOf(plane);
	if (index != -1)
		this.planes.splice(index, 1);
	this.CheckMissionEnd();
};

Airstrike.prototype.CheckMissionEnd = function()
{
	if (this.IsAirborne())
		return;

	this.mission = undefined;
	if (this.marker)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_RadioBarrageImpact).RemoveEntity(this.marker);
	this.marker = undefined;
};

/**
 * Once the airstrip is destroyed its planes cannot land any more; they finish the run and crash
 * (AirstrikePlane.js checks that the airstrip is still there).
 */
Airstrike.prototype.OnDestroy = function()
{
	if (this.marker)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_RadioBarrageImpact).RemoveEntity(this.marker);
};

Engine.RegisterComponentType(IID_Airstrike, "Airstrike", Airstrike);

/**
 * The "airstrike" player command: { "entities": [...], "mission": "bomb" | "guns", "x": ..., "z": ... }.
 * g_Commands lives in public's Commands.js; register on every load order (script load and component init).
 */
function RegisterAirstrikeCommand()
{
	if (typeof g_Commands == "undefined" || g_Commands["airstrike"])
		return;

	g_Commands["airstrike"] = function(player, cmd, data)
	{
		for (const ent of data.entities || [])
		{
			const cmpAirstrike = Engine.QueryInterface(ent, IID_Airstrike);
			if (cmpAirstrike && cmpAirstrike.Order(cmd.mission, +cmd.x, +cmd.z))
				return;
		}
	};
}

try
{
	RegisterAirstrikeCommand();
}
catch (e)
{
	// g_Commands is not available yet; Init/OnDeserialized register the command.
}
