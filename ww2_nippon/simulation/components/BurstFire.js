/**
 * Magazine-fed guns (the Destroyer's naval guns): fire `Shots` rounds at the attack's RepeatTime, then pause
 * for `ReloadTime` before the next burst. Attack calls PerformAttack on a fixed RepeatTime interval, so this
 * wraps Attack.PerformAttack (public's Attack.js is loaded before mod components) and lets the calls that fall
 * inside the reload pass without firing. A gun left idle for a full reload starts its next fight with a full
 * magazine.
 */
function BurstFire() {}

BurstFire.prototype.Schema =
	"<a:help>Fires the ranged attack in bursts with a reload pause in between.</a:help>" +
	"<element name='Shots' a:help='Rounds per burst'><data type='positiveInteger'/></element>" +
	"<element name='ReloadTime' a:help='Pause after a burst, in milliseconds'><data type='nonNegativeInteger'/></element>";

BurstFire.prototype.Init = function()
{
	this.shotsLeft = +this.template.Shots;
	this.reloadUntil = 0;
	this.lastShot = 0;
};

BurstFire.prototype.GetTime = function()
{
	return Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime();
};

/** Whether a round can leave the barrel now (refills the magazine after a reload or a long pause). */
BurstFire.prototype.CanFire = function()
{
	const now = this.GetTime();
	if (now < this.reloadUntil)
		return false;
	if (this.shotsLeft <= 0 || now - this.lastShot >= +this.template.ReloadTime)
		this.shotsLeft = +this.template.Shots;
	return true;
};

BurstFire.prototype.RegisterShot = function()
{
	const now = this.GetTime();
	this.lastShot = now;
	if (--this.shotsLeft <= 0)
		this.reloadUntil = now + +this.template.ReloadTime;
};

Engine.RegisterComponentType(IID_BurstFire, "BurstFire", BurstFire);

{
	const performAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		// Limited ammunition (AmmoSupply.js): no round, no shot
		const cmpAmmoSupply = Engine.QueryInterface(this.entity, IID_AmmoSupply);
		if (cmpAmmoSupply && !cmpAmmoSupply.HasAmmo())
			return undefined;
		const cmpBurstFire = Engine.QueryInterface(this.entity, IID_BurstFire);
		if (cmpBurstFire && !cmpBurstFire.CanFire())
			return undefined;
		cmpBurstFire?.RegisterShot();
		cmpAmmoSupply?.Consume();
		return performAttack.apply(this, arguments);
	};
}
