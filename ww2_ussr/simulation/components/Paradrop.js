/**
 * Headquarters paradrop. A structure with this component can call a transport plane that flies across the map
 * and drops a squad of paratroopers on a chosen piece of land (see ParadropPlane.js and ParachuteDescent.js).
 *
 * The player picks a point that has been explored and is land (not water, not the map edge) and sends the
 * "paradrop" command. After `Delay` ms a `Plane` appears at the map edge, flies over the target along the line
 * from this structure, drops `Count` units of `Squad` and leaves on the far side. If the plane is shot down
 * before it reaches the drop point nothing is dropped and the cost is not refunded. Only one flight can be in
 * the air at a time and the structure then reloads for `Cooldown` ms.
 */
function Paradrop() {}

Paradrop.prototype.Schema =
	"<element name='Plane'><text/></element>" +
	"<element name='Squad' a:help='Template of the dropped units'><text/></element>" +
	"<element name='Count' a:help='Units per drop'><data type='positiveInteger'/></element>" +
	"<element name='Cost'><interleave>" +
		"<element name='food'><data type='nonNegativeInteger'/></element>" +
		"<element name='wood'><data type='nonNegativeInteger'/></element>" +
		"<element name='stone'><data type='nonNegativeInteger'/></element>" +
		"<element name='metal'><data type='nonNegativeInteger'/></element>" +
	"</interleave></element>" +
	"<element name='Cooldown' a:help='Milliseconds before the next drop can be called'><data type='nonNegativeInteger'/></element>" +
	"<element name='Delay' a:help='Milliseconds between the call and the plane appearing'><data type='nonNegativeInteger'/></element>" +
	"<optional>" +
		"<element name='RequiredTechnology' a:help='Technology the player must have researched'><text/></element>" +
	"</optional>";

/** Metres from the map edge where the plane appears and disappears */
Paradrop.prototype.EDGE_MARGIN = 24;
/** Metres around the drop point that must all be land */
Paradrop.prototype.LAND_PROBE = 9;
/** The ground must be this far above the water level (m) */
Paradrop.prototype.SHORE_MARGIN = 0.4;

Paradrop.prototype.Init = function()
{
	this.readyTime = 0;
	this.plane = undefined;
	this.pendingSpawn = false;
	RegisterParadropCommand();
};

Paradrop.prototype.OnDeserialized = function()
{
	RegisterParadropCommand();
};

Paradrop.prototype.GetCost = function()
{
	const cost = {};
	for (const type in this.template.Cost)
		if (+this.template.Cost[type])
			cost[type] = +this.template.Cost[type];
	return cost;
};

Paradrop.prototype.GetRemainingCooldown = function()
{
	return Math.max(0, this.readyTime - Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime());
};

Paradrop.prototype.IsAirborne = function()
{
	return this.pendingSpawn || this.plane !== undefined;
};

Paradrop.prototype.IsUnlocked = function()
{
	if (!this.template.RequiredTechnology)
		return true;
	const cmpTechnologyManager = QueryOwnerInterface(this.entity, IID_TechnologyManager);
	return !!cmpTechnologyManager && cmpTechnologyManager.IsTechnologyResearched(this.template.RequiredTechnology);
};

/** For the GUI (see zz_AirstrikeHooks.js) */
Paradrop.prototype.GetStatus = function()
{
	return {
		"airborne": this.IsAirborne(),
		"remaining": this.GetRemainingCooldown(),
		"unlocked": this.IsUnlocked(),
		"requires": this.template.RequiredTechnology || "",
		"cost": this.GetCost(),
		"cooldown": +this.template.Cooldown,
		"delay": +this.template.Delay,
		"count": +this.template.Count
	};
};

Paradrop.prototype.Notify = function(message)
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

/** Whether (x, z) and a ring of points around it are inside the map and above the water. */
Paradrop.prototype.IsLand = function(x, z)
{
	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	const cmpWaterManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_WaterManager);
	const size = cmpTerrain.GetMapSize();
	const probes = [[0, 0]];
	for (let i = 0; i < 6; ++i)
		probes.push([Math.cos(i * Math.PI / 3) * this.LAND_PROBE, Math.sin(i * Math.PI / 3) * this.LAND_PROBE]);
	return probes.every(([dx, dz]) => {
		const px = x + dx;
		const pz = z + dz;
		return px > this.EDGE_MARGIN && pz > this.EDGE_MARGIN && px < size - this.EDGE_MARGIN && pz < size - this.EDGE_MARGIN &&
			cmpTerrain.GetGroundLevel(px, pz) >= cmpWaterManager.GetWaterLevel(px, pz) + this.SHORE_MARGIN;
	});
};

/**
 * Calls a drop on (x, z).
 * @return {boolean} Whether it was accepted.
 */
Paradrop.prototype.Order = function(x, z)
{
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpOwnership || !cmpPosition || !cmpPosition.IsInWorld())
		return false;

	if (!this.IsUnlocked())
	{
		this.Notify(markForTranslation("The paradrop is not available yet."));
		return false;
	}

	if (this.IsAirborne())
	{
		this.Notify(markForTranslation("The transport is still in the air."));
		return false;
	}

	if (this.GetRemainingCooldown() > 0)
	{
		this.Notify(markForTranslation("The next transport is not ready yet."));
		return false;
	}

	const owner = cmpOwnership.GetOwner();
	const cmpRangeManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager);
	if (cmpRangeManager.GetLosVisibilityPosition(x, z, owner) == "hidden")
	{
		this.Notify(markForTranslation("The drop zone has not been explored."));
		return false;
	}

	if (!this.IsLand(x, z))
	{
		this.Notify(markForTranslation("The drop zone must be on dry land."));
		return false;
	}

	const cmpPlayer = QueryOwnerInterface(this.entity, IID_Player);
	if (!cmpPlayer || !cmpPlayer.TrySubtractResources(this.GetCost()))
		return false;

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	this.readyTime = cmpTimer.GetTime() + +this.template.Cooldown;
	this.pendingSpawn = true;

	// Target marker for the whole flight
	const marker = Engine.AddEntity("special/radio_barrage_marker");
	const cmpMarkerPosition = Engine.QueryInterface(marker, IID_Position);
	if (cmpMarkerPosition)
		cmpMarkerPosition.JumpTo(x, z);
	const cmpMarkerOwnership = Engine.QueryInterface(marker, IID_Ownership);
	if (cmpMarkerOwnership)
		cmpMarkerOwnership.SetOwner(owner);
	this.marker = marker;

	const hq = cmpPosition.GetPosition2D();
	cmpTimer.SetTimeout(this.entity, IID_Paradrop, "SpawnPlane", +this.template.Delay, {
		"x": x,
		"z": z,
		"owner": owner,
		"fromX": hq.x,
		"fromZ": hq.y
	});

	this.Notify(markForTranslation("Paradrop ordered. The transport plane is on its way!"));
	return true;
};

/**
 * Distance from (ox, oz) along the unit vector (dx, dz) to the playable edge of the map (inside EDGE_MARGIN).
 */
Paradrop.prototype.DistanceToEdge = function(ox, oz, dx, dz)
{
	const size = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain).GetMapSize();
	const half = size / 2;
	if (Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager).GetLosCircular())
	{
		// |o - c + t d| = R  ->  t^2 + 2 t (o-c).d + |o-c|^2 - R^2 = 0
		const radius = half - this.EDGE_MARGIN;
		const px = ox - half;
		const pz = oz - half;
		const b = px * dx + pz * dz;
		const c = px * px + pz * pz - radius * radius;
		return Math.max(0, -b + Math.sqrt(Math.max(0, b * b - c)));
	}

	let t = Infinity;
	const lo = this.EDGE_MARGIN;
	const hi = size - this.EDGE_MARGIN;
	if (dx > 1e-6)
		t = Math.min(t, (hi - ox) / dx);
	else if (dx < -1e-6)
		t = Math.min(t, (lo - ox) / dx);
	if (dz > 1e-6)
		t = Math.min(t, (hi - oz) / dz);
	else if (dz < -1e-6)
		t = Math.min(t, (lo - oz) / dz);
	return Math.max(0, t);
};

Paradrop.prototype.SpawnPlane = function(data)
{
	this.pendingSpawn = false;
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	// Lost the headquarters while the plane was being prepared: the flight is cancelled
	if (!cmpOwnership || cmpOwnership.GetOwner() != data.owner)
	{
		this.CheckEnd();
		return;
	}

	// The plane arrives along the line from the headquarters through the drop point, and leaves on the far side
	let ux = data.x - data.fromX;
	let uz = data.z - data.fromZ;
	let length = Math.hypot(ux, uz);
	if (length < 60)
	{
		// Target right next to the headquarters: come in from the middle of the map outwards
		const half = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain).GetMapSize() / 2;
		ux = data.x - half;
		uz = data.z - half;
		length = Math.hypot(ux, uz);
		if (length < 1)
		{
			ux = 1;
			uz = 0;
			length = 1;
		}
	}
	ux /= length;
	uz /= length;

	const back = this.DistanceToEdge(data.x, data.z, -ux, -uz);
	const forward = this.DistanceToEdge(data.x, data.z, ux, uz);
	const entry = { "x": data.x - ux * back, "z": data.z - uz * back };
	const exit = { "x": data.x + ux * forward, "z": data.z + uz * forward };

	const plane = Engine.AddEntity(this.template.Plane);
	const cmpPlanePosition = Engine.QueryInterface(plane, IID_Position);
	const cmpPlaneOwnership = Engine.QueryInterface(plane, IID_Ownership);
	const cmpParadropPlane = Engine.QueryInterface(plane, IID_ParadropPlane);
	if (!cmpPlanePosition || !cmpPlaneOwnership || !cmpParadropPlane)
	{
		if (plane)
			Engine.DestroyEntity(plane);
		this.CheckEnd();
		return;
	}

	cmpPlaneOwnership.SetOwner(data.owner);
	cmpPlanePosition.JumpTo(entry.x, entry.z);
	cmpPlanePosition.SetYRotation(Math.atan2(ux, uz));

	this.plane = plane;
	cmpParadropPlane.Start({
		"paradrop": this.entity,
		"x": data.x,
		"z": data.z,
		"dir": { "x": ux, "z": uz },
		"exit": exit,
		"squad": this.template.Squad,
		"count": +this.template.Count,
		"owner": data.owner
	});
};

/** Called by the plane when it has left the map or was shot down. */
Paradrop.prototype.PlaneDone = function(plane)
{
	if (this.plane === plane)
		this.plane = undefined;
	this.CheckEnd();
};

Paradrop.prototype.CheckEnd = function()
{
	if (this.IsAirborne())
		return;
	this.RemoveMarker();
};

Paradrop.prototype.RemoveMarker = function()
{
	if (this.marker)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_RadioBarrageImpact).RemoveEntity(this.marker);
	this.marker = undefined;
};

Paradrop.prototype.OnDestroy = function()
{
	this.RemoveMarker();
};

Engine.RegisterComponentType(IID_Paradrop, "Paradrop", Paradrop);

/**
 * The "paradrop" player command: { "entities": [...], "x": ..., "z": ... }.
 * g_Commands lives in public's Commands.js; register on every load order (script load and component init).
 */
function RegisterParadropCommand()
{
	if (typeof g_Commands == "undefined" || g_Commands["paradrop"])
		return;

	g_Commands["paradrop"] = function(player, cmd, data)
	{
		for (const ent of data.entities || [])
		{
			const cmpParadrop = Engine.QueryInterface(ent, IID_Paradrop);
			if (cmpParadrop && cmpParadrop.Order(+cmd.x, +cmd.z))
				return;
		}
	};
}

try
{
	RegisterParadropCommand();
}
catch (e)
{
	// g_Commands is not available yet; Init/OnDeserialized register the command.
}
