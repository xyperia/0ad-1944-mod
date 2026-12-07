/**
 * Marker component enabling explosion VFX and audio on vehicle destruction alongside <DeathDamage> and <SpawnEntityOnDeath>.
 */
function VehicleExplosion() {}

VehicleExplosion.prototype.Schema = "<empty/>";
VehicleExplosion.prototype.Init = function() {};
VehicleExplosion.prototype.Serialize = null;

Engine.RegisterComponentType(IID_VehicleExplosion, "VehicleExplosion", VehicleExplosion);
