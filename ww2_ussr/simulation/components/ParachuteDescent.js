/**
 * A unit that arrives by parachute (see ParadropPlane.js). While it sinks the unit hangs `Rate` metres per second
 * lower under a canopy entity that follows it; touching down removes the canopy. A unit that would land in water
 * is lost.
 */
function ParachuteDescent() {}

ParachuteDescent.prototype.Schema =
	"<element name='Rate' a:help='Descent speed in metres per second'><ref name='positiveDecimal'/></element>" +
	"<element name='Canopy' a:help='Template of the canopy entity'><text/></element>";

/** Milliseconds between two steps of the descent */
ParachuteDescent.prototype.STEP = 100;

ParachuteDescent.prototype.Init = function()
{
	this.height = 0;
};

/** @param {number} height - Metres above the ground the unit starts at. */
ParachuteDescent.prototype.Start = function(height)
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return;

	this.height = height;
	cmpPosition.SetHeightOffset(height);

	this.canopy = Engine.AddEntity(this.template.Canopy);
	this.UpdateCanopy();
	this.timer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).SetInterval(this.entity, IID_ParachuteDescent, "Step", this.STEP, this.STEP, null);
};

ParachuteDescent.prototype.UpdateCanopy = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	const cmpCanopyPosition = this.canopy !== undefined && Engine.QueryInterface(this.canopy, IID_Position);
	if (!cmpCanopyPosition || !cmpPosition || !cmpPosition.IsInWorld())
		return;

	const pos = cmpPosition.GetPosition2D();
	cmpCanopyPosition.JumpTo(pos.x, pos.y);
	cmpCanopyPosition.SetHeightOffset(this.height);
	cmpCanopyPosition.SetYRotation(cmpPosition.GetRotation().y);
};

ParachuteDescent.prototype.Step = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
	{
		this.Finish();
		return;
	}

	this.height -= +this.template.Rate * this.STEP / 1000;
	if (this.height > 0)
	{
		cmpPosition.SetHeightOffset(this.height);
		this.UpdateCanopy();
		return;
	}

	this.height = 0;
	cmpPosition.SetHeightOffset(0);
	const pos = cmpPosition.GetPosition2D();
	const lost = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain).GetGroundLevel(pos.x, pos.y) <
		Engine.QueryInterface(SYSTEM_ENTITY, IID_WaterManager).GetWaterLevel(pos.x, pos.y);
	this.Finish();
	if (lost)
		Engine.DestroyEntity(this.entity);
};

/** Touched down (or removed): stop and take the canopy away. */
ParachuteDescent.prototype.Finish = function()
{
	if (this.timer)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).CancelTimer(this.timer);
	this.timer = undefined;
	if (this.canopy !== undefined)
		Engine.DestroyEntity(this.canopy);
	this.canopy = undefined;
};

ParachuteDescent.prototype.IsDescending = function()
{
	return this.timer !== undefined;
};

ParachuteDescent.prototype.OnDestroy = function()
{
	this.Finish();
};

Engine.RegisterComponentType(IID_ParachuteDescent, "ParachuteDescent", ParachuteDescent);
